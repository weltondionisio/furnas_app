"""Verificações numéricas com rasters sintéticos pequenos, fora dos dados publicados."""
from pathlib import Path
import contextlib
import importlib.util
import io
import json
import math
import tempfile
import unittest
from unittest.mock import patch
import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import transform_geom

SPEC = importlib.util.spec_from_file_location('prep_adas', Path(__file__).resolve().parents[1] / 'scripts/preparar_perimetros.py')
prep = importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(prep)

def rectangle(x0, y0, x1, y1):
    return {'type': 'Polygon', 'coordinates': [[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]]}

CONTINUOUS = {'id': 'bio_01', 'tipo': 'raster_continuo', 'nome': 'Temperatura', 'periodo': '1970–2000'}
CATEGORICAL = {'id': 'mb_cobertura_30m', 'tipo': 'raster_categorico', 'nome': 'Cobertura', 'periodo': '2025', 'legenda': {'3': {'rotulo': 'Formação Florestal'}, '33': {'rotulo': 'Rio, lago e oceano'}}}

class RasterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.root = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def raster(self, name, values, transform=None, crs='EPSG:4326', nodata=-9999, scale=1, offset=0):
        path = self.root / name; path.parent.mkdir(parents=True, exist_ok=True)
        data = np.asarray(values, dtype='float32')
        with rasterio.open(path, 'w', driver='GTiff', width=data.shape[1], height=data.shape[0], count=1, dtype=data.dtype, crs=crs, transform=transform or from_origin(0, data.shape[0], 1, 1), nodata=nodata) as dst:
            dst.write(data, 1); dst.scales = (scale,); dst.offsets = (offset,)
        return path

    def test_polygon_hole_nodata_valid_zero_scaling_and_block_invariance(self):
        data = np.arange(16).reshape(4,4).astype(float); data[0,3] = -9999
        p = self.raster('native.tif', data, scale=.1, offset=2)
        geom = {'type':'Polygon', 'coordinates': [[[0,0],[2,0],[2,2],[4,2],[4,4],[0,4],[0,0]], [[1,2],[2,2],[2,3],[1,3],[1,2]]]}
        expected = np.array([data[r,c] for r in range(4) for c in range(4) if (r < 2 or c < 2) and (r,c) != (1,1) and data[r,c] != -9999])
        self.assertIn(0, expected); self.assertEqual(expected.size,10)
        expected = (expected*.1+2)*2
        before = p.read_bytes()
        for block in (1,2,512):
            stat = prep.medir([p], geom, CONTINUOUS, 2, block)
            self.assertEqual(stat['n_pixels'],10); self.assertAlmostEqual(stat['media'],expected.mean())
            self.assertAlmostEqual(stat['dp_pixels'],expected.std(ddof=1)); self.assertEqual(stat['status'],'ok')
            self.assertAlmostEqual(stat['minimo'],4); self.assertAlmostEqual(stat['maximo'],expected.max())
        self.assertEqual(before,p.read_bytes())

    def test_categorical_names_counts_and_hectares(self):
        p = self.raster('classes.tif', [[3,33],[3,-9999]])
        result = prep.medir([p],rectangle(0,0,2,2),CATEGORICAL,bloco=1)
        self.assertEqual(result['n_pixels'],3); self.assertNotIn('media',result)
        self.assertEqual([r['rotulo'] for r in result['classes']],['Formação Florestal','Rio, lago e oceano'])
        self.assertEqual([r['n_pixels'] for r in result['classes']],[2,1])
        self.assertAlmostEqual(sum(r['percentual'] for r in result['classes']),100)
        self.assertAlmostEqual(sum(r['area_ha'] for r in result['classes']),result['area_valida_ha'])
        for invalid in (9,3.5):
            bad = self.raster('bad.tif', [[invalid]])
            with self.assertRaises(ValueError): prep.medir([bad],rectangle(0,0,1,1),CATEGORICAL)

    def test_aligned_municipal_tiles_fill_nodata_without_double_counting(self):
        full = np.arange(24).reshape(4,6).astype(float)
        left = full[:,:4].copy(); left[1,3] = -9999
        a = self.raster('maraba.tif',left); b = self.raster('parauapebas.tif',full[:,2:],from_origin(2,4,1,1))
        for paths in ([a,b],[b,a]):
            result = prep.medir(paths,rectangle(0,0,6,4),CONTINUOUS,bloco=2)
            self.assertEqual(result['n_pixels'],24); self.assertAlmostEqual(result['media'],full.mean()); self.assertAlmostEqual(result['dp_pixels'],full.std(ddof=1))

    def test_conflicting_or_misaligned_tiles_are_rejected_without_interpolation(self):
        a = self.raster('a.tif',np.ones((4,4))); b = self.raster('b.tif',np.ones((4,4))*2,from_origin(2,4,1,1))
        with self.assertRaisesRegex(ValueError,'conflitantes'): prep.medir([a,b],rectangle(0,0,6,4),CONTINUOUS)
        b = self.raster('b.tif',np.ones((4,4)),from_origin(2.5,4,1,1))
        with self.assertRaisesRegex(ValueError,'alinhamento'): prep.medir([a,b],rectangle(0,0,6,4),CONTINUOUS)
        b = self.raster('b.tif',np.ones((4,4)),from_origin(2,4,.5,1))
        with self.assertRaisesRegex(ValueError,'divergentes'): prep.medir([a,b],rectangle(0,0,6,4),CONTINUOUS)

    def test_empty_or_outside_mask_is_missing_not_zero_and_one_pixel_has_no_sd(self):
        p = self.raster('empty.tif', [[-9999]])
        for geom in (rectangle(0,0,1,1),rectangle(50,50,51,51)):
            result = prep.medir([p],geom,CONTINUOUS); self.assertEqual(result['status'],'sem_pixels_validos'); self.assertIsNone(result['media']); self.assertIsNone(result['dp_pixels'])
        p = self.raster('zero.tif', [[0]])
        result = prep.medir([p],rectangle(0,0,1,1),CONTINUOUS)
        self.assertEqual(result['status'],'ok'); self.assertEqual(result['media'],0); self.assertIsNone(result['dp_pixels'])
        # Polygon too small to include the centre of any native pixel.
        self.assertEqual(prep.medir([p],rectangle(0,0,.1,.1),CONTINUOUS)['status'],'sem_pixels_validos')

    def test_projected_area_is_converted_to_hectares_and_multipolygon_is_supported(self):
        p = self.raster('projected.tif',[[1,2],[3,4]],from_origin(0,200,100,100),crs='EPSG:3857')
        geom = transform_geom('EPSG:3857','EPSG:4326',rectangle(0,0,200,200))
        result = prep.medir([p],geom,CONTINUOUS)
        self.assertEqual(result['n_pixels'],4); self.assertAlmostEqual(result['area_valida_ha'],4); self.assertIn('planimétrica',result['metodo_area'])
        multi={'type':'MultiPolygon','coordinates':[rectangle(0,0,1,1)['coordinates'],rectangle(2,0,3,1)['coordinates']]}
        single=prep.area_vetorial(rectangle(0,0,1,1)); self.assertAlmostEqual(prep.area_vetorial(multi),2*single,places=5)

    def test_preparation_hashes_cache_and_preservation_of_originals(self):
        folder=self.root/'site/data'; folder.mkdir(parents=True)
        p=self.raster('dados_brutos/worldclim/Bio_01_recorte.tif',[[24,26],[25,27]])
        layer={**CONTINUOUS,'territorios':{'1504208':{'status':'disponivel','estatisticas':{'fator_adicional':1}}}}
        raw=json.dumps({'camadas':[layer]}).encode(); (folder/'catalogo.json').write_bytes(raw)
        features=[{'type':'Feature','properties':{'id':id,'nome':id,'fase':'Proposta'},'geometry':rectangle(0,0,1+i,2)} for i,id in enumerate(prep.IDS)]
        area_raw=json.dumps({'type':'FeatureCollection','features':features}).encode(); (folder/'areas_furnas.geojson').write_bytes(area_raw)
        (folder/'assistente_extra.json').write_text('{"preservar":true}')
        (folder/'censo.json').write_text('{"preservar":true}')
        before={f:f.read_bytes() for f in (p,folder/'catalogo.json',folder/'assistente_extra.json',folder/'censo.json',folder/'areas_furnas.geojson')}
        with contextlib.redirect_stdout(io.StringIO()): result=prep.preparar(self.root)
        self.assertEqual(result['catalogo_sha256'],prep.hash_bytes(raw)); self.assertEqual(result['areas_sha256'],prep.hash_bytes(area_raw))
        self.assertNotEqual(result['perimetros'][prep.IDS[0]]['rasters']['bio_01']['n_pixels'],result['perimetros'][prep.IDS[1]]['rasters']['bio_01']['n_pixels'])
        with patch.object(prep,'medir',side_effect=AssertionError('Cache deveria evitar nova leitura')),contextlib.redirect_stdout(io.StringIO()): prep.preparar(self.root)
        for f,data in before.items(): self.assertEqual(f.read_bytes(),data)
        # Change geometry: cache must be rebuilt for the modified perimeter.
        features[0]['geometry']=rectangle(0,0,2,2); (folder/'areas_furnas.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features}))
        with patch.object(prep,'medir',wraps=prep.medir) as calls,contextlib.redirect_stdout(io.StringIO()): prep.preparar(self.root)
        self.assertEqual(calls.call_count,1)

    def test_consolidated_file_is_preferred_and_additional_worldclim_factors_must_agree(self):
        p=self.raster('dados_brutos/mapbiomas/cobertura_30m_2025.tif',[[3]])
        self.raster('dados_brutos/mapbiomas/cobertura_30m_1504208_2025.tif',[[33]])
        layer={**CATEGORICAL,'origem_id':'cobertura_30m','territorios':{'1504208':{'status':'disponivel'}}}
        self.assertEqual(prep.fontes(self.root,layer,{}),[p])
        layer={**CONTINUOUS,'territorios':{'a':{'status':'disponivel','estatisticas':{'fator_adicional':.1}},'b':{'status':'disponivel','estatisticas':{'fator_adicional':1}}}}
        with self.assertRaisesRegex(ValueError,'divergentes'): prep.fator_da_camada(layer,{})

    def test_unlinked_legacy_files_and_historical_accumulations_are_not_used_as_2025_data(self):
        p=self.raster('dados_brutos/mapbiomas/acumulada_1504208_2025.tif',[[1]])
        layer={'id':'mb_acumulada','origem_id':'acumulada','periodo':'2025','territorios':{'1504208':{'status':'disponivel'}}}
        local={'acumulada':{'periodo':'1985–2025','arquivos':[{'codigo_municipio':'1504208','arquivo_local':p.name}]}}
        self.assertEqual(prep.fontes(self.root,layer,{}),[])
        self.assertEqual(prep.fontes(self.root,layer,local),[])
        local['acumulada']['periodo']='2025'
        self.assertEqual(prep.fontes(self.root,layer,local),[p.resolve()])

if __name__ == '__main__': unittest.main()
