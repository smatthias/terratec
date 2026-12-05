"""Independent DXF audit, manual fixture checks and read/write round-trip."""
import collections, json, sys
from pathlib import Path
import ezdxf
source, output = map(Path, sys.argv[1:3])
assert ezdxf.__version__ == '1.4.5', ezdxf.__version__
doc = ezdxf.readfile(source)
audit = doc.audit()
assert not audit.errors and not audit.fixes, (audit.errors, audit.fixes)
assert doc.dxfversion == 'AC1015' and doc.units == 4
entities = list(doc.modelspace())
assert collections.Counter(e.dxftype() for e in entities) == {'LINE':17, 'ARC':1, 'TEXT':4}
assert collections.Counter(e.dxf.layer for e in entities) == {'TT_WALLS':12,'TT_OPENINGS':6,'TT_LABELS':3,'TT_NOTES':1}
refs = [json.loads(e.get_xdata('TERRATEC')[0].value) for e in entities]
assert len({json.dumps(ref,sort_keys=True) for ref in refs}) == 22
walls = [e for e,ref in zip(entities,refs) if ref['kind']=='wall']
points = [point for e in walls for point in (e.dxf.start,e.dxf.end)]
assert max(p.x for p in points) == 7000 and min(p.x for p in points) == -7000
assert max(p.y for p in points) == 2000 and min(p.y for p in points) == -2000
north = next(e for e,ref in zip(entities,refs) if ref=={'kind':'wall','roomId':'room-a','wallId':'north'})
assert tuple(north.dxf.start)==(-3000,2000,0) and tuple(north.dxf.end)==(3000,2000,0)
doc.saveas(output/'roundtrip.dxf')
for name in ['changed','unitless','missing-id']:
 d=ezdxf.readfile(source)
 if name=='changed':
  e=list(d.modelspace())[0];p=e.dxf.end;e.dxf.end=(p.x+1,p.y,p.z)
 elif name=='unitless': d.units=0
 else: list(d.modelspace())[0].discard_xdata('TERRATEC')
 d.saveas(output/(name+'.dxf'))
print(json.dumps({'reader':'ezdxf','version':ezdxf.__version__,'auditErrors':0,'auditFixes':0,'entities':22,'units':'mm','wallBoundsMm':[-7000,-2000,7000,2000],'roundtripWritten':True}))
