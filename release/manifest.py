from pathlib import Path
base=Path('Omega')
with open('manifest.nsh','w',encoding='utf-8') as out:
 for p in sorted(base.rglob('*'),reverse=True):
  rel=str(p.relative_to(base)).replace('/','\\').replace('$','$$')
  out.write(('RMDir' if p.is_dir() else 'Delete')+' "$INSTDIR\\'+rel+'"\n')
