import json
import subprocess


def get(url):
    out = subprocess.run(['curl', '-s', '--max-time', '60', '-H', 'user-agent: Mozilla/5.0', url],
                         capture_output=True, text=True).stdout
    return json.loads(out)


weeks = {}
for w in (0, 1, 2):
    data = get(f'https://reanime.cz/api/v1/schedule?week={w}')
    weeks[str(w)] = data
    print('week', w, len(data.get('schedule') or []), sum(len(d['episodes']) for d in data['schedule']))

json.dump({'weeks': weeks}, open('data/schedule.json', 'w'))
