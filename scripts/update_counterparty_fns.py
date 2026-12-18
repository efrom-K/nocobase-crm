#!/usr/bin/env python3
"""Operator job. Discover a published FNS ZIP, download as a whole, atomically import. No INNs leave this host."""
import argparse
import datetime as dt
from html.parser import HTMLParser
from pathlib import Path
import sqlite3
import tempfile
from urllib.request import build_opener, HTTPRedirectHandler, Request
from import_counterparty_fns import ARCHIVE, build

PASSPORT='https://www.nalog.gov.ru/rn77/opendata/7707329152-debtam/'
MAX_ARCHIVE=6 * 1024**3


class OfficialOnly(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if newurl!=PASSPORT and not ARCHIVE.fullmatch(newurl):
            raise ValueError('Refused a redirect outside the official dataset')
        return super().redirect_request(req,fp,code,msg,headers,newurl)


class Links(HTMLParser):
    def __init__(self):
        super().__init__();self.urls=set()
    def handle_starttag(self,tag,attrs):
        href=dict(attrs).get('href','')
        if tag=='a' and ARCHIVE.fullmatch(href):self.urls.add(href)


def current_url(html):
    parser=Links();parser.feed(html)
    if not parser.urls:raise ValueError('No supported archive in the FNS passport; old index retained')
    latest=max(parser.urls,key=lambda u: ARCHIVE.fullmatch(u)[1])
    if ARCHIVE.fullmatch(latest)[1]>dt.date.today().strftime('%Y%m%d'):raise ValueError('Future archive date')
    return latest


def sync(dest, force=False, describe=False):
    http=build_opener(OfficialOnly())
    req=lambda url:Request(url, headers={'User-Agent':'CRM-FNS-Snapshot/1.0'})
    with http.open(req(PASSPORT),timeout=30) as resp:
        page=resp.read(2*1024**2+1)
        if len(page)>2*1024**2:raise ValueError('Unexpected passport size')
        source=current_url(page.decode('utf-8','replace'))
    if describe:
        print(source);return
    if dest.exists() and not force:
        old=sqlite3.connect(dest.resolve().as_uri()+'?mode=ro',uri=True)
        try:
            if old.execute("SELECT v FROM meta WHERE k='source'").fetchone()==(source,):
                print('Already indexed:',source);return
        finally:old.close()
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        fn=Path(tmp)/'snapshot.zip'
        with http.open(req(source),timeout=90) as resp,fn.open('wb') as f:
            length=resp.headers.get('Content-Length')
            if length and int(length)>MAX_ARCHIVE:raise ValueError('Archive too large')
            total=0
            for block in iter(lambda:resp.read(1024**2),b''):
                total+=len(block)
                if total>MAX_ARCHIVE:raise ValueError('Archive too large')
                f.write(block)
            if length and total!=int(length):raise ValueError('Incomplete download')
        print('Indexed organizations:',build(fn,dest,source),source)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('output',type=Path)
    p.add_argument('--force',action='store_true',help='Re-download even when the archive URL has not changed')
    p.add_argument('--print-source',action='store_true',help='Only inspect the passport, no archive or file changes')
    args=p.parse_args();sync(args.output,args.force,args.print_source)
