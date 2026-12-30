"""Validación local sin modificar los activos.
python preflight.py
python preflight.py --asset BB-09 --candidate archivo.svg --inkscape "C:/Program Files/Inkscape/bin/inkscape.exe"
El segundo modo verifica contenido de salida. No autoriza publicaciones.
"""
from pathlib import Path
import argparse,hashlib,json,re,subprocess,sys,xml.etree.ElementTree as ET
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
M=json.loads((HERE/'manifest.json').read_text(encoding='utf8'))
NS='{http://www.w3.org/2000/svg}'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def visible_ids(root):
 out={}
 def walk(e,hidden=False):
  hidden=hidden or e.get('display')=='none' or e.get('visibility')=='hidden' or bool(re.search(r'(?:display\s*:\s*none|visibility\s*:\s*hidden)',e.get('style','')))
  if not hidden and e.get('id'):out[e.get('id')]=e
  for c in e:walk(c,hidden)
 walk(root);return out
def inspect(p,a,canonical=False):
 errors=[]
 try:r=ET.parse(p).getroot()
 except Exception as e:return [f'XML inválido: {e}']
 if r.tag!=NS+'svg':errors.append('Namespace SVG incorrecto')
 if [r.get('width'),r.get('height')]!=list(map(str,a['dimensiones_px'])) or r.get('viewBox')!=a['viewBox']:errors.append('Dimensiones/viewBox distintos de la plantilla maestra')
 if len({e.get('id') for e in r.iter() if e.get('id')})!=len([e for e in r.iter() if e.get('id')]):errors.append('IDs duplicados')
 for e in r.iter():
  if e.tag in (NS+'script',NS+'foreignObject'):errors.append('Elemento no permitido')
  if any(k.lower().startswith('on') for k in e.attrib):errors.append('Manejador de eventos no permitido')
  if any(re.search(r'^https?://',v,re.I) for k,v in e.attrib.items() if k.lower().endswith('href')):errors.append('Recurso externo no permitido')
  if e.tag==NS+'style' and re.search(r'@import\b|url\(\s*["\']?https?://',e.text or '',re.I):errors.append('Importación externa no permitida')
 if canonical:
  if sha(p)!=a['sha256']:errors.append('SHA-256 no coincide')
  if len(list(r.iter(NS+'text')))!=a['texto_editable']:errors.append('Cantidad de textos distinta')
  if a['id'] in ['BB-01','BB-02','BB-03','BB-04','BB-05','BB-06'] and any(e.tag in (NS+'text',NS+'rect',NS+'ellipse') for e in r.iter()):errors.append('Identidad no convertida totalmente a trazados')
  return errors
 vis=visible_ids(r)
 if any(k.startswith('guias-') or k.startswith('guia-') for k in vis):errors.append('Guías visibles')
 if 'rotulo-ejemplo' in vis or 'fondo-ejemplo' in vis:errors.append('Rótulo EJEMPLO visible: no publicar')
 for k,e in vis.items():
  if e.tag!=NS+'text':continue
  val=''.join(e.itertext()).strip()
  if not val:errors.append(f'Campo vacío {k}')
  if re.search(r'\[[^\]]+\]|\bEJEMPLO\b|\bde muestra\b|No publicar como noticia real|Sustituir (?:únicamente )?por',val,re.I):errors.append(f'Marcador de demostración: {k}')
 # All visible editable fields are required except optional image, caption, and example label.
 optional={'rotulo-ejemplo','placeholder-imagen','placeholder-video','contexto-1','contexto-2','titular-2','titular-3','evidencia-2','evidencia-3','afirmacion-2'}
 for k in a['campos_editables']:
  if k not in optional and (k not in vis or vis[k].tag!=NS+'text'):errors.append(f'Campo obligatorio ausente: {k}')
 return errors
def candidate_geometry(p,a,exe):
 try:
  q=subprocess.run([exe,str(p.resolve()),'--query-all'],capture_output=True,text=True,check=True)
 except Exception as e:return [f'No se ejecutó Inkscape: {e}']
 boxes={z[0]:list(map(float,z[1:])) for l in q.stdout.splitlines() if len(z:=l.split(','))==5}
 root=ET.parse(p).getroot();vis=visible_ids(root);safe=a['safe_xyxy'];errors=[];used=[]
 for k,e in vis.items():
  # Fixed signatures and editable text; ignore graphics/guide shapes.
  if not(e.tag==NS+'text' or k in {'marca','descriptor','marca-michi','marca-noticiero'}):continue
  if k not in boxes:errors.append(f'Sin geometría: {k}');continue
  x,y,w,h=boxes[k];xy=(x,y,x+w,y+h)
  lim=safe
  if a['id']=='BB-07':lim=[110,845,934,981] # leave room for watermark
  if x<lim[0]-1 or y<lim[1]-1 or x+w>lim[2]+1 or y+h>lim[3]+1:errors.append(f'Fuera de zona segura: {k} {xy}')
  for j,other in used:
   if min(xy[2],other[2])>max(xy[0],other[0]) and min(xy[3],other[3])>max(xy[1],other[1]):errors.append(f'Solapamiento: {k} / {j}')
  used.append((k,xy))
 return errors
def main():
 p=argparse.ArgumentParser();p.add_argument('--candidate',type=Path);p.add_argument('--asset');p.add_argument('--inkscape',default='inkscape');args=p.parse_args()
 if args.candidate:
  a=next((x for x in M['activos'] if x['id']==args.asset),None)
  if not a or a['id'] in [f'BB-{i:02}' for i in range(1,7)]:p.error('Indicar una plantilla BB-07 … BB-13')
  errs=inspect(args.candidate,a)
  if not errs:errs+=candidate_geometry(args.candidate,a,args.inkscape)
  print('\n'.join(errs) if errs else 'OK: comprobaciones automáticas; revisión humana y derechos siguen pendientes.')
  return int(bool(errs))
 all_errors=[]
 for a in M['activos']:
  errs=inspect(ROOT/a['archivo'],a,True);print(a['id'], 'OK' if not errs else '; '.join(errs));all_errors.extend(errs)
 return int(bool(all_errors))
if __name__=='__main__':sys.exit(main())
