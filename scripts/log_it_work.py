#!/usr/bin/env python3
"""Record IT work in the home dashboard using an existing CRM session."""
import argparse
import json
import os
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('title')
    parser.add_argument('summary', help='Result or next step')
    parser.add_argument('--affected', default='')
    parser.add_argument('--kind', choices=('support', 'incident', 'maintenance'), default='maintenance')
    parser.add_argument('--status', choices=('open', 'waiting', 'done'), default='done')
    args = parser.parse_args()
    values = {key: value.strip() for key, value in vars(args).items()}
    if not values['title'] or not values['summary']:
        parser.error('title and summary must contain text')
    if len(values['title']) > 160 or len(values['affected']) > 160 or len(values['summary']) > 2000:
        parser.error('title and affected allow 160 characters, summary allows 2000')
    token = os.environ.get('NB_TOKEN')
    if not token:
        parser.error('NB_TOKEN must contain an active CRM token')
    values['work_on'] = datetime.now(ZoneInfo('Europe/Moscow')).date().isoformat()
    endpoint = 'https://crm.ykinvest.ru/api/crm_it_work:create'
    request = urllib.request.Request(endpoint, data=json.dumps(values).encode(), headers={
        'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token, 'X-Authenticator': 'basic',
    })
    with urllib.request.urlopen(request, timeout=15) as response:
        print(json.load(response)['data']['id'])


if __name__ == '__main__':
    main()
