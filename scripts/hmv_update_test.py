"""Offline fixtures for publication boundaries and download failures."""
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

import hmv_update as u


def archive(text):
    stream = io.BytesIO()
    with ZipFile(stream, 'w') as package:
        package.writestr('data.xml', text)
    return stream.getvalue()


def prices(start, cents, end=''):
    return archive(f'''<HMPRoot HMP_Gueltig_ab="2024-01-01" HMP_Version="3.0" Schema_Version="3.2">
        <HMP><HMP4>X0501</HMP4><Gueltig_ab>{start}</Gueltig_ab><Gueltig_bis>{end}</Gueltig_bis>
        <Hoechstpreis>{cents}</Hoechstpreis></HMP></HMPRoot>''')


def kbv(raw, start):
    last = u.quarter(start.year, (start.month-1)//3+1)[1]
    group = dict(id='EX', primary=[dict(positions=['X0501'])], extra=[], combo=[])
    return dict(tables={'groups': [group]}, periods={'SDHM': {'version': raw.decode()}},
                start=str(start), end=str(last))


def page(*links):
    return ''.join(f'<a href="{url}">Datei</a>' for url in links).encode()


class Validity(unittest.TestCase):
    def test_calendar(self):
        for number, last in enumerate(['03-31', '06-30', '09-30', '12-31'], 1):
            start, end = u.quarter(2028, number)
            self.assertEqual(str(end), '2028-' + last)
            self.assertEqual(end + u.DAY, u.quarter(2028 + number//4, number % 4 + 1)[0])
        self.assertEqual(u.iso('2028-02-29') + u.DAY, date(2028, 3, 1))
        with self.assertRaises(ValueError):
            u.iso('2027-02-29')

    def test_intersection_and_open_end(self):
        start = date(2027, 1, 1)
        periods = {'SDICD': {'from': '2027-01-01', 'until': '2027-12-31'},
                   'SDHMA': {'from': '2027-01-15', 'until': ''}}
        self.assertEqual(u.common_period(start, periods), ('2027-01-15', '2027-03-31'))
        periods['SDKT'] = {'from': '2026-01-01', 'until': '2027-02-14'}
        self.assertEqual(u.common_period(start, periods), ('2027-01-15', '2027-02-14'))
        periods['SDHMA']['from'] = '2027-02-15'
        with self.assertRaises(ValueError):
            u.common_period(start, periods)

    def test_date_inside_quarter_and_expiry(self):
        def source(day, **data):
            return dict(start=day, nominal=day, url='file_'+day, sha256='abc', **data)
        old = source('2026-11-01', end='', blank=[{'group': 'EX'}], periods={})
        new = dict(old, start='2027-02-01', end='2027-02-28', blank=[{'group': ''}])
        tariff = source('2026-12-01', rows=[['X0501','2026-12-01','2027-01-14',0],
                                            ['X0501','2027-01-15','9999-12-31',2345]])
        pkg = dict(kbv(b'1', date(2027, 1, 1)), url='kbv.jar', sha256='1')
        parts = list(u.intervals(pkg, [old, new], [tariff]))
        self.assertEqual([(i['validFrom'], i['validUntil'], i['prices']['X0501']) for i in parts],
                         [('2027-01-01','2027-01-14',0), ('2027-01-15','2027-01-31',2345),
                          ('2027-02-01','2027-02-28',2345)])
        self.assertEqual(parts[-1]['blank'], new['blank'])
        self.assertNotEqual(parts[0]['tariff'], parts[1]['tariff'])
        self.assertEqual(parts[1]['tariff'], parts[2]['tariff'])
        self.assertIsNone(u.active([old,new], '2027-03-01'))
        self.assertIsNone(u.active([new], '2027-01-31'))

    def test_expiring_position_limits_quarter(self):
        pkg = dict(kbv(b'1', date(2027, 1, 1)), url='kbv.jar', sha256='1')
        blank = dict(start='2026-01-01', nominal='2026-01-01', end='9999-12-31',
                     url='blank', sha256='2', periods={}, blank=[{'group': 'EX'}])
        tariff = dict(start='2027-01-01', nominal='2027-01-01', url='hmp', sha256='3',
                      rows=[['X0501', '2027-01-01', '2027-02-01', 100]])
        segments=list(u.intervals(pkg,[blank],[tariff]))
        self.assertEqual([s['validUntil'] for s in segments],['2027-02-01'])
        tariff['rows'][0][0]='X9999'
        with self.assertRaises(ValueError):
            list(u.intervals(pkg,[blank],[tariff]))

    def test_prices(self):
        start = date(2027, 1, 1)
        hmp = u.price_archive(prices('2026-12-31','30.47','2027-01-31'),start)
        self.assertEqual(hmp['start'], str(start))
        self.assertEqual(u.rates_at(hmp['rows'],'2027-01-31'),{'X0501':3047})
        self.assertEqual(u.rates_at(hmp['rows'],'2027-02-01'),{})
        superseded = [['X0501', '2026-06-01', '9999-12-31', 2800]] + hmp['rows']
        self.assertEqual(u.rates_at(superseded,'2026-12-30'),{'X0501':2800})
        self.assertEqual(u.rates_at(superseded,'2027-01-31'),{'X0501':3047})
        self.assertEqual(u.rates_at(superseded,'2027-02-01'),{})
        with self.assertRaises(ValueError):
            u.rates_at(hmp['rows'] + [['X0501','2026-12-31','2027-01-31',12]],str(start))
        for bad in ['0.001','-1','NaN']:
            with self.assertRaises(ValueError):
                u.price_archive(prices('2027-01-01',bad),start)

    def test_sources(self):
        name = 'kbv_stammdateien.2027.1.'
        for url in ['https://falsch.example/'+name+'1.jar',u.KBV.replace('https:','http:')+name+'1.jar',
                    name+'1.jar?foreign',name+'1.jar.exe']:
            with self.assertRaises(ValueError):
                u.discover(u.KBV,page(url))
        self.assertEqual(u.discover(u.KBV,page(name+'9.jar',name+'10.jar'))[date(2027,1,1)][0],10)
        with self.assertRaises(ValueError):
            u.xml_file(archive('<!DOCTYPE root><root/>'))
        with self.assertRaises(ValueError):
            u.price_archive(archive('<HMPRoot HMP_Version="4.0"/>'),date(2027,1,1))


class Update(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.index = self.root / 'index.json'
        self.old = u.KBV+'kbv_stammdateien.2027.4.1.jar'
        self.new = u.KBV+'kbv_stammdateien.2028.1.1.jar'
        self.blank = ('https://www.gkv-datenaustausch.de/media/dokumente/leistungserbringer_1/aerzte/'
                      'technische_anlagen___aktuell/SDHMBV_1.0_GKV-SV_tf2027q1_nr2.zip')
        price = ('https://www.gkv-heilmittel.de/media/dokumente/heilmittelpreisstammdatei/'
                 'Hoechstpreise-Alle-Heilmittelbereiche-Stand_')
        self.p1, self.p2 = price+'01-10-27.zip', price+'01-01-28~1.zip'
        self.files = {u.KBV:page(self.old), self.old:b'Q4', self.new:b'Q1', u.BLANK:page(self.blank),
                      self.blank:archive('''<root><header><interface><version V="1.0"/></interface>
                        <document_type_cd V="SDHMBV"/><service_tmr V="2027-01-01.."/>
                        <origination_dttm V="2026-12-10"/></header>
                        <indikation><diagnosegruppe V="EX"/></indikation></root>'''),
                      u.PRICES:page(self.p1,price+'01-01-28.zip',self.p2),
                      self.p1:prices('2027-10-01','30.47'), self.p2:prices('2028-01-01','32.21')}
        self.hits = []
        mock = patch.object(u,'kbv_archive',side_effect=kbv)
        mock.start()
        self.addCleanup(mock.stop)

    def fetch(self, url, headers, limit):
        content = self.files[url]
        tag = {'If-None-Match': u.digest(content)}
        self.hits.append((url,headers == tag))
        return (None if headers == tag else content), tag

    def test_rollover_cache_and_revisions(self):
        before = u.sync(self.root,self.fetch)
        self.assertEqual(len(before),1)
        self.hits.clear()
        self.assertEqual(u.sync(self.root,self.fetch),before)
        self.assertEqual(sum(hit for url,hit in self.hits),4)
        self.files[u.KBV] = page(self.new)
        after = u.sync(self.root,self.fetch)
        self.assertEqual(after[0],before[0])
        self.assertEqual(after[1]['from'],'2028-01-01')
        def read(r):
            return json.loads((self.root/'catalogs'/(r['hash']+'.json')).read_bytes())
        self.assertEqual([read(r)['prices']['X0501'] for r in after],[3047,3221])
        correction=self.new.replace('.1.jar','.2.jar')
        self.files[correction]=b'Q1.2'
        self.files[u.KBV]=page(correction)
        revised=u.sync(self.root,self.fetch)
        self.assertNotEqual(revised[1],after[1])
        self.assertEqual(read(after[1])['versions']['SDHM'],'Q1')
        self.files[u.KBV]=page(self.new)
        self.assertEqual(u.sync(self.root,self.fetch),revised)

    def test_midquarter_revision_retains_earlier_days(self):
        before = u.sync(self.root,self.fetch)
        correction = self.old.replace('.1.jar','.2.jar')
        self.files[u.KBV] = page(correction)
        self.files[correction] = b'Q4.2'
        def corrected(raw, start):
            return dict(kbv(raw,start), start='2027-11-15', end='2027-12-20')
        with patch.object(u, 'kbv_archive', side_effect=corrected):
            releases = u.sync(self.root,self.fetch)
        self.assertEqual([(r['from'],r['until']) for r in releases],
                         [('2027-10-01','2027-11-14'),('2027-11-15','2027-12-20')])
        self.assertTrue((self.root/'catalogs'/(before[0]['hash']+'.json')).exists())

    def test_failed_download_or_substitution_keeps_previous_index(self):
        u.sync(self.root,self.fetch)
        previous=self.index.read_bytes()
        for candidate in [b'changed', b'']:
            self.files[self.p1]=candidate
            with self.assertRaises(ValueError):
                u.sync(self.root,self.fetch)
            self.assertEqual(self.index.read_bytes(),previous)
            self.assertFalse(json.loads((self.root/'status.json').read_bytes())['ok'])
        with self.assertRaises(TimeoutError):
            u.sync(self.root,lambda *args: (_ for _ in ()).throw(TimeoutError()))
        self.assertEqual(self.index.read_bytes(),previous)

    def test_watch_interval_and_retry(self):
        with patch('sys.argv',['hmv_update.py','--watch']), \
             patch.object(u,'sync',side_effect=[TimeoutError(),[]]), \
             patch.object(u.time,'sleep',side_effect=[None,KeyboardInterrupt()]) as sleep, \
             patch('builtins.print'):
            with self.assertRaises(KeyboardInterrupt):
                u.main()
            self.assertEqual([x[0][0] for x in sleep.call_args_list],[3600,86400])

    def test_no_concurrent_writers(self):
        with (self.root/'update.lock').open('a') as lock:
            u.fcntl.flock(lock,u.fcntl.LOCK_EX)
            with self.assertRaises(BlockingIOError):
                u.sync(self.root,self.fetch)
            self.assertFalse(self.hits)
