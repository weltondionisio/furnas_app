"""Calcula estatísticas dos rasters nativos dentro de cada ADA; não altera dados de origem."""
from pathlib import Path
from contextlib import ExitStack
from collections import Counter, defaultdict
from datetime import datetime, timezone
import argparse
import csv
import hashlib
import json
import math
import numpy as np
import rasterio
from rasterio.features import geometry_mask, geometry_window
from rasterio.windows import Window, transform as window_transform
from rasterio.warp import transform_geom
from pyproj import CRS, Geod

ROOT = Path(__file__).resolve().parents[1]
ALGORITHM = 'ada-centro-pixel-mosaico-sem-reamostragem-v1'
IDS = ('ada_pesquisa_mineral', 'ada_lp_eia_rima')

def ler(path, default=None):
    '''Lê o JSON local, usando o valor padrão quando previsto.'''
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else default

def gravar(path, value):
    '''Grava a estrutura de dados em JSON codificado em UTF-8.'''
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + '.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(',', ':')), encoding='utf-8')
    tmp.replace(path)

def hash_bytes(raw):
    '''Calcula a assinatura dos bytes do arquivo.'''
    return hashlib.sha256(raw).hexdigest()

def assinatura(value):
    '''Gera a assinatura usada para relacionar a estatística à versão dos dados.'''
    return hash_bytes(json.dumps(value, ensure_ascii=False, sort_keys=True, default=str).encode())

def area_vetorial(geometry):
    '''Calcula a área do perímetro com uma projeção adequada.'''
    if geometry['type'] not in ('Polygon', 'MultiPolygon'):
        raise ValueError('Esperado Polygon ou MultiPolygon WGS84.')
    polygons = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
    geod = Geod(ellps='WGS84'); total = 0.
    for polygon in polygons:
        if not polygon:
            raise ValueError('Polígono sem anel exterior.')
        areas = []
        for ring in polygon:
            if len(ring) < 4 or ring[0] != ring[-1] or any(len(p) != 2 or not all(math.isfinite(v) for v in p) or abs(p[0]) > 180 or abs(p[1]) > 90 for p in ring):
                raise ValueError('Anel WGS84 inválido ou não fechado.')
            xs, ys = zip(*ring); areas.append(abs(geod.polygon_area_perimeter(xs, ys)[0]))
        area = areas[0] - sum(areas[1:])
        if area <= 0:
            raise ValueError('Área vetorial inválida.')
        total += area
    return total / 10000

def fontes(app, layer, local):
    """Prefere o TIFF consolidado atual; caso contrário reúne as partes municipais."""
    folder = app / 'dados_brutos' / ('worldclim' if layer['id'].startswith('bio_') else 'mapbiomas')
    if layer['id'].startswith('bio_'):
        p = folder / f"Bio_{int(layer['id'][-2:]):02d}_recorte.tif"
        return [p] if p.is_file() else []
    origin = layer.get('origem_id', layer['id'].removeprefix('mb_'))
    consolidated = folder / f'{origin}_2025.tif'
    if consolidated.is_file():
        return [consolidated]
    paths = []
    for code, info in layer.get('territorios', {}).items():
        if info.get('status') != 'disponivel':
            continue
        candidates = []
        if info.get('fonte_arquivo'):
            candidates.append(info['fonte_arquivo'])
        product = local.get(origin, {})
        # Um inventário antigo pode apontar para acumulados históricos, mesmo com
        # nomes terminados em 2025. Só reutiliza links do período publicado.
        records = product.get('arquivos', []) if str(product.get('periodo')) == str(layer.get('periodo')) else []
        for item in records:
            if str(item.get('codigo_municipio')) == str(code):
                candidates.extend(item[k] for k in ('raster_app', 'arquivo_local') if item.get(k))
        for item in candidates:
            p = Path(str(item)); name = str(item).replace('\\', '/').split('/')[-1]
            options = [p] if p.is_absolute() else [folder / p]
            options.append(folder / name)
            found = next((q.resolve() for q in options if q.is_file()), None)
            if found:
                if found not in paths:
                    paths.append(found)
                break
    return paths

def fator_da_camada(layer, config):
    '''Obtém o fator de conversão definido para a variável.'''
    if not layer['id'].startswith('bio_'):
        return 1.
    factors = {float(t['estatisticas']['fator_adicional']) for t in layer.get('territorios', {}).values() if t.get('status') == 'disponivel' and 'fator_adicional' in t.get('estatisticas', {})}
    if len(factors) > 1:
        raise ValueError('Fatores WorldClim divergentes entre municípios.')
    factor = next(iter(factors)) if factors else float(config.get('worldclim', {}).get('fatores_adicionais', {}).get(layer['id'], 1))
    if not math.isfinite(factor) or factor <= 0:
        raise ValueError('Fator WorldClim inválido.')
    return factor

def medir(arquivos, geometria, layer, fator=1., bloco=512):
    """Lê a grade original em blocos e une partes alinhadas, contando cada pixel uma vez."""
    if not arquivos:
        raise FileNotFoundError('Raster nativo não encontrado.')
    if not isinstance(bloco, int) or bloco < 1:
        raise ValueError('Tamanho de bloco inválido.')
    cat = layer['tipo'] == 'raster_categorico'
    n = 0; mean = 0.; m2 = 0.; minimum = maximum = None; total_area = 0.
    counts = Counter(); class_areas = defaultdict(float)
    with ExitStack() as stack:
        sources = [stack.enter_context(rasterio.open(p)) for p in arquivos]
        ref = sources[0]; tr = ref.transform
        if ref.crs is None or tr.b != 0 or tr.d != 0 or tr.a <= 0 or tr.e >= 0:
            raise ValueError('Esperado raster norte-acima, sem rotação e com CRS declarado.')
        scale = float(ref.scales[0]); offset = float(ref.offsets[0]); shifts = []
        if not all(math.isfinite(v) for v in (scale, offset, fator)):
            raise ValueError('Escala ou offset não finitos.')
        if cat and (scale != 1 or offset != 0 or fator != 1):
            raise ValueError('Raster categórico com fator de escala: confirme os códigos antes de processar.')
        for src in sources:
            if src.crs != ref.crs or src.count != 1 or any(not math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-12) for a, b in zip((src.transform.a, src.transform.b, src.transform.d, src.transform.e), (tr.a, tr.b, tr.d, tr.e))) or src.scales[0] != scale or src.offsets[0] != offset:
                raise ValueError('Partes com CRS, grade, resolução ou escala divergentes; não será feita reamostragem.')
            dx = (src.transform.c - tr.c) / tr.a; dy = (src.transform.f - tr.f) / tr.e
            if abs(dx - round(dx)) > 1e-6 or abs(dy - round(dy)) > 1e-6:
                raise ValueError('Partes fora do alinhamento da grade nativa.')
            shifts.append((int(round(dx)), int(round(dy))))
        crs = CRS.from_user_input(ref.crs)
        if crs.is_geographic:
            # As grades de entrada esperadas são geográficas, em graus.
            if any(not math.isclose(ax.unit_conversion_factor, math.pi / 180, rel_tol=1e-8) for ax in crs.axis_info[:2]):
                raise ValueError('CRS geográfico não expresso em graus.')
            geod = crs.get_geod(); fixed_area = None
            area_method = 'Área geodésica dos pixels inteiros selecionados pelo centro; grade geográfica sem rotação.'
        elif crs.is_projected and len(crs.axis_info) >= 2:
            geod = None
            fixed_area = abs(tr.a * tr.e) * crs.axis_info[0].unit_conversion_factor * crs.axis_info[1].unit_conversion_factor / 10000
            area_method = 'Área planimétrica dos pixels inteiros selecionados pelo centro; unidades do CRS convertidas para hectares.'
        else:
            raise ValueError('CRS sem método de área suportado.')
        geom = transform_geom('EPSG:4326', ref.crs, geometria)
        bounds = geometry_window(ref, [geom], boundless=True)
        c0 = max(math.floor(bounds.col_off), min(dx for dx, _ in shifts))
        r0 = max(math.floor(bounds.row_off), min(dy for _, dy in shifts))
        c1 = min(math.ceil(bounds.col_off + bounds.width), max(dx + src.width for src, (dx, _) in zip(sources, shifts)))
        r1 = min(math.ceil(bounds.row_off + bounds.height), max(dy + src.height for src, (_, dy) in zip(sources, shifts)))
        for row in range(r0, r1, bloco):
            for col in range(c0, c1, bloco):
                height, width = min(bloco, r1 - row), min(bloco, c1 - col)
                win = Window(col, row, width, height)
                inside = geometry_mask([geom], out_shape=(height, width), transform=window_transform(win, tr), invert=True, all_touched=False)
                if not inside.any():
                    continue
                values = np.zeros((height, width), dtype='float64'); valid = np.zeros((height, width), dtype=bool)
                for src, (dx, dy) in zip(sources, shifts):
                    if col >= dx + src.width or row >= dy + src.height or col + width <= dx or row + height <= dy:
                        continue
                    data = src.read(1, window=Window(col - dx, row - dy, width, height), boundless=True, masked=True, out_dtype='float64')
                    good = inside & ~np.ma.getmaskarray(data) & np.isfinite(data.data)
                    overlap = good & valid
                    if np.any(values[overlap] != data.data[overlap]):
                        raise ValueError('Pixels sobrepostos com valores conflitantes nas partes de origem.')
                    take = good & ~valid; values[take] = data.data[take]; valid |= good
                if not valid.any():
                    continue
                raw = values[valid]
                if geod is not None:
                    x0 = tr.c + col * tr.a; x1 = x0 + tr.a
                    lat0 = tr.f + np.arange(row, row + height) * tr.e
                    areas = np.array([abs(geod.polygon_area_perimeter([x0, x1, x1, x0], [y, y, y + tr.e, y + tr.e])[0]) / 10000 for y in lat0])
                    weights = np.broadcast_to(areas[:, None], values.shape)[valid]
                else:
                    weights = np.full(raw.size, fixed_area)
                total_area += float(weights.sum())
                if cat:
                    if not np.all(raw == np.floor(raw)):
                        raise ValueError('Código categórico não inteiro.')
                    unique, frequencies = np.unique(raw, return_counts=True)
                    for code, frequency in zip(unique.tolist(), frequencies.tolist()):
                        code = int(code)
                        if not layer.get('legenda', {}).get(str(code), {}).get('rotulo'):
                            raise ValueError(f'Classe {code} sem legenda nominal no catálogo. Prepare as legendas antes das ADAs.')
                        counts[code] += int(frequency); class_areas[code] += float(weights[raw == code].sum())
                else:
                    data = (raw * scale + offset) * fator
                    if not np.isfinite(data).all():
                        raise ValueError('Valores não finitos após escala.')
                    k = data.size; batch_mean = float(data.mean()); delta = batch_mean - mean
                    m2 += float(np.square(data - batch_mean).sum()) + delta * delta * n * k / (n + k)
                    mean += delta * k / (n + k)
                    minimum = float(data.min()) if minimum is None else min(minimum, float(data.min()))
                    maximum = float(data.max()) if maximum is None else max(maximum, float(data.max()))
                n += int(raw.size)
        result = dict(status='ok' if n else 'sem_pixels_validos', n_pixels=n, arquivos=[Path(p).name for p in arquivos], crs=str(ref.crs), resolucao=list(ref.res), escala_metadado=scale, offset_metadado=offset, fator_adicional=fator, area_valida_ha=total_area, metodo_area=area_method, metodo_mascara='Centro do pixel dentro da ADA; anéis internos excluídos; sem reamostragem; sobreposição de fontes contada uma vez.')
        if cat:
            result['classes'] = [dict(codigo=code, rotulo=layer['legenda'][str(code)]['rotulo'], n_pixels=count, percentual=100 * count / n, area_ha=class_areas[code]) for code, count in sorted(counts.items())]
        else:
            result.update(media=mean if n else None, dp_pixels=math.sqrt(max(0., m2) / (n - 1)) if n > 1 else None, minimo=minimum, maximo=maximum, metodo_dp='Desvio padrão amostral dos pixels válidos, ddof=1; média aritmética sem ponderação por área.')
        return result

# Cálculo das estatísticas independentes para cada área do projeto.
def preparar(app=None):
    '''Mede as camadas nos perímetros e grava o índice espacial para o assistente.'''
    app = Path(app or ROOT).resolve(); folder = app / 'site/data'
    catpath, areapath = folder / 'catalogo.json', folder / 'areas_furnas.geojson'
    raw, area_raw = catpath.read_bytes(), areapath.read_bytes()
    catalog = json.loads(raw.decode('utf-8-sig')); areas = json.loads(area_raw.decode('utf-8-sig'))
    features = areas.get('features', [])
    if len(features) != 2 or {f.get('properties', {}).get('id') for f in features} != set(IDS):
        raise ValueError('Esperadas exatamente as duas ADAs Furnas com os IDs conhecidos.')
    config = ler(app / 'configuracao_dados.json', {}); appconfig = ler(folder / 'configuracao_app.json', {})
    local = ler(app / 'dados_brutos/mapbiomas/catalogo_local.json', {})
    output = folder / 'estatisticas_adas.json'; old = ler(output, {})
    layers = [l for l in catalog['camadas'] if l.get('exibir_app') is not False and l['id'] not in appconfig.get('camadas_excluidas', []) and l['tipo'] in ('raster_categorico', 'raster_continuo') and any(t.get('status') == 'disponivel' for t in l.get('territorios', {}).values())]
    if not layers:
        raise ValueError('O catálogo ainda não tem rasters publicados. Prepare os mapas do app antes das estatísticas das ADAs.')
    result = dict(versao=1, algoritmo=ALGORITHM, catalogo_sha256=hash_bytes(raw), areas_sha256=hash_bytes(area_raw), gerado_em=datetime.now(timezone.utc).isoformat(), perimetros={}, pendencias=[], regra='Cada ADA é calculada separadamente. Não somar ADAs sobrepostas. Censo e FINBRA continuam municipais; não são repartidos por área.')
    reports = []; total = len(layers) * len(features); done = 0
    for feature in features:
        id = feature['properties']['id']; geom = feature['geometry']
        perim = dict(nome=feature['properties']['nome'], fase=feature['properties'].get('fase'), area_geodesica_ha=area_vetorial(geom), rasters={})
        result['perimetros'][id] = perim
        for layer in layers:
            done += 1; sig = None
            try:
                paths = fontes(app, layer, local)
                if not paths:
                    raise FileNotFoundError('TIFF de origem não encontrado na pasta de dados brutos.')
                factor = fator_da_camada(layer, config)
                fingerprints = [dict(arquivo=str(p.resolve()), bytes=p.stat().st_size, mtime_ns=p.stat().st_mtime_ns) for p in paths]
                sig = assinatura(dict(algoritmo=ALGORITHM, arquivos=fingerprints, geometria=geom, tipo=layer['tipo'], periodo=layer.get('periodo'), legenda=layer.get('legenda'), fator=factor))
                cached = old.get('perimetros', {}).get(id, {}).get('rasters', {}).get(layer['id'], {})
                if cached.get('assinatura') == sig and cached.get('status') in ('ok', 'sem_pixels_validos'):
                    stat = cached
                else:
                    stat = medir(paths, geom, layer, factor); stat['assinatura'] = sig
                if fingerprints != [dict(arquivo=str(p.resolve()), bytes=p.stat().st_size, mtime_ns=p.stat().st_mtime_ns) for p in paths]:
                    raise RuntimeError('O TIFF mudou durante a leitura; execute novamente.')
                if stat['status'] != 'ok':
                    result['pendencias'].append(dict(perimetro=id, variavel=layer['id'], problema='Sem pixels válidos dentro da ADA; não significa ausência do fenômeno.'))
            except Exception as error:
                stat = dict(status='sem_fonte' if isinstance(error, FileNotFoundError) else 'erro', n_pixels=0, problema=str(error))
                result['pendencias'].append(dict(perimetro=id, variavel=layer['id'], problema=str(error)))
            perim['rasters'][layer['id']] = stat
            reports.append(dict(perimetro=perim['nome'], variavel=layer['nome'], periodo=layer.get('periodo'), status=stat['status'], n_pixels=stat['n_pixels'], media=stat.get('media'), dp_pixels=stat.get('dp_pixels'), area_valida_ha=stat.get('area_valida_ha'), classes=' | '.join(c['rotulo'] for c in stat.get('classes', [])), problema=stat.get('problema', '')))
            print(f'{done}/{total} — {perim["nome"]} / {layer["nome"]}: {stat["status"]}', flush=True)
    if catpath.read_bytes() != raw or areapath.read_bytes() != area_raw:
        raise RuntimeError('O catálogo ou os perímetros mudaram durante a preparação. Execute novamente.')
    gravar(output, result)
    diagnostic = app / 'dados_brutos/diagnostico'; diagnostic.mkdir(parents=True, exist_ok=True)
    csvpath = diagnostic / 'estatisticas_adas.csv'
    with csvpath.open('w', newline='', encoding='utf-8-sig') as f:
        writer = csv.DictWriter(f, fieldnames=list(reports[0]), delimiter=';'); writer.writeheader(); writer.writerows(reports)
    print(f'\nGerado: {output}\nRelatório: {csvpath}\nPublique site/data/estatisticas_adas.json junto com os arquivos atualizados do app.')
    print(f'{sum(r["status"] == "ok" for r in reports)}/{total} combinações ADA × variável disponíveis. Nenhum TIFF, dado municipal ou índice anterior foi alterado.')
    return result

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument('--app', type=Path)
    preparar(parser.parse_args().app)
