import json
import subprocess


def get(url):
    out = subprocess.run(['curl', '-s', '--max-time', '60', '-H', 'user-agent: Mozilla/5.0', url],
                         capture_output=True, text=True).stdout
    return json.loads(out)


# Neighbouring weeks are fetched too: a viewer's local week can start before the
# stored Monday, so edge cards come from the week either side.
weeks = {}
for w in (-1, 0, 1, 2):
    data = get(f'https://reanime.cz/api/v1/schedule?week={w}')
    weeks[data['week_start']] = data
    print('week', w, data['week_start'], sum(len(d['episodes']) for d in data['schedule']))

json.dump({'weeks': weeks}, open('data/schedule.json', 'w'))
