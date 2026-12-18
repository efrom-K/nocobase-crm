"""Offline: synthetic FNS fixtures only; no FNS records or network."""
from pathlib import Path
import tempfile
import zipfile
import sqlite3
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from import_counterparty_fns import build
from update_counterparty_fns import current_url
SOURCE='https://file.nalog.ru/opendata/7707329152-debtam/data-20250125-structure-20181201.zip'
XML='''<?xml version="1.0" encoding="windows-1251"?>
<Файл ТипИнф="ОТКРДАННЫЕ6" КолДок="1"><Документ ИдДок="synthetic" ДатаСост="10.01.2025">
<СведНП НаимОрг="Тест" ИННЮЛ="0000000018"/>
<СведНедоим НаимНалог="A" ОбщСумНедоим="0.11"/><СведНедоим НаимНалог="B" ОбщСумНедоим="2.32"/>
</Документ></Файл>'''

class ImportTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.z=Path(self.temp.name)/'fixture.zip'
        self.db=Path(self.temp.name)/'facts.sqlite'
    def pack(self,xml=XML):
        with zipfile.ZipFile(self.z,'w',zipfile.ZIP_DEFLATED) as z:
            z.writestr('synthetic.xml',xml.encode('cp1251'))
    def test_build_reimport_and_corrupt_rejection(self):
        self.pack(); self.assertEqual(build(self.z,self.db,SOURCE),1)
        with sqlite3.connect(self.db) as c:
            self.assertEqual(c.execute('SELECT rub,as_of FROM debts').fetchall(),[('2.43','2025-01-10')])
        ino=self.db.stat().st_ino;self.assertEqual(build(self.z,self.db,SOURCE),1)
        self.assertEqual(self.db.stat().st_ino,ino)
        for old,new in [('КолДок="1"','КолДок="2"'),('2.32','x'),('ОТКРДАННЫЕ6','OTHER'),
                        ('10.01.2025','14.02.2025'),('<Файл ','<!DOCTYPE Файл []><Файл ')]:
            self.pack(XML.replace(old,new))
            with self.assertRaises((ValueError, sqlite3.Error)):build(self.z,self.db,SOURCE)
            self.assertEqual(self.db.stat().st_ino,ino)
    def test_archive_discovery(self):
        older=SOURCE.replace('20250125','20240125')
        fake=SOURCE.replace('file.nalog.ru','example.org')
        html=''.join('<a href="'+u+'">archive</a>' for u in [older,SOURCE,fake])
        self.assertEqual(current_url(html),SOURCE)
        for url in (fake,SOURCE.replace('https:','http:'),SOURCE+'?bad',SOURCE.replace('20250125','20990125')):
            with self.assertRaises(ValueError):current_url('<a href="'+url+'">x</a>')
    def test_untrusted_or_missing_source(self):
        self.pack()
        with self.assertRaises(ValueError):build(self.z,self.db,'https://example.org/a.zip')
        self.assertFalse(self.db.exists())
if __name__=='__main__':unittest.main()
