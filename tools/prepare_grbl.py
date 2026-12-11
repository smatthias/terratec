"""Build pinned, test-only upstream GRBL check-mode validator; no firmware edits."""
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import urllib.request

root = Path(__file__).resolve().parents[1]
target = Path(sys.argv[1]).resolve()
target.mkdir(parents=True, exist_ok=False)
references = json.loads((root / 'fixtures/controller-grbl/consumer-v1.json').read_text())
for reference in references:
    with urllib.request.urlopen(reference['url'], timeout=40) as response:
        data = response.read(reference['bytes'] + 1)
    if len(data) != reference['bytes'] or hashlib.sha256(data).hexdigest() != reference['sha256']:
        raise ValueError('Pinned source archive checksum/size mismatch: ' + reference['name'])
    destination = target / reference['name']
    destination.mkdir()
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for member in archive.getmembers():
            parts = Path(member.name).parts[1:]
            if not parts:
                continue
            if not (member.isfile() or member.isdir()) or '..' in parts:
                raise ValueError('Unsupported source archive member')
            member.name = str(Path(*parts))
            archive.extract(member, destination, filter='data')
    reference['checksumVerified'] = True

firmware = target / 'firmware/grbl'
parser_digest = hashlib.sha256((firmware / 'gcode.c').read_bytes()).hexdigest()
simulator = firmware / 'sim-reference'
shutil.copytree(target / 'simulator', simulator)
# Only host initialization/reporting is adapted. Parser, protocol, planning and
# motion implementation remain the exact upstream firmware sources.
validator = simulator / 'validator.c'
text = validator.read_text()
init = '  protocol_main_loop();'
report = '  orig_report_status_message(status_code);'
if text.count(init) != 1 or text.count(report) != 1:
    raise ValueError('Unexpected upstream validator hook layout')
text = text.replace(init, '  settings_restore(SETTINGS_RESTORE_ALL);\n  settings_init();\n  gc_init();\n  plan_reset();\n' + init)
text = text.replace(report, report + '\n  if (!status_code) { fprintf(args.output_file,"[TTPOS:%.6f,%.6f,%.6f]\\n", gc_state.position[0], gc_state.position[1], gc_state.position[2]); }')
validator.write_text(text)
# GCC 10+ defaults to -fno-common; the upstream AVR host stubs predate that.
result = subprocess.run(['make', '-C', str(simulator), 'gvalidate', 'FLAGS=-g -O2 -fcommon'], capture_output=True, text=True, timeout=120)
(target / 'build.log').write_text(result.stdout + result.stderr)
if result.returncode:
    raise RuntimeError('Upstream validator build failed; see ' + str(target / 'build.log'))
if hashlib.sha256((firmware / 'gcode.c').read_bytes()).hexdigest() != parser_digest:
    raise ValueError('Firmware parser changed during preparation')
executable = simulator / 'gvalidate.exe'
metadata = {'references': references, 'parserSha256': parser_digest,
            'hostValidatorSha256': hashlib.sha256(validator.read_bytes()).hexdigest(),
            'executableSha256': hashlib.sha256(executable.read_bytes()).hexdigest(),
            'hostChanges': ['initialize default EEPROM/settings/parser/planner', 'report parser positions after successful blocks'],
            'compilerFlags': '-g -O2 -fcommon', 'mode': 'GRBL $C check mode; no hardware execution'}
reference_file = target / 'verified-consumer.json'
reference_file.write_text(json.dumps(metadata, indent=2) + '\n')
if os.environ.get('GITHUB_ENV'):
    with open(os.environ['GITHUB_ENV'], 'a') as env:
        env.write('TERRATEC_GRBL_VALIDATOR=' + str(executable) + '\n')
        env.write('TERRATEC_GRBL_REFERENCE=' + str(reference_file) + '\n')
print(json.dumps({'executable': str(executable), 'reference': str(reference_file), 'parserSha256': parser_digest}))
