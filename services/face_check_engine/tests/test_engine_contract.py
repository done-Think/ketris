import contextlib
import json
import sys
import types
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import match_server

CONTRACT = json.loads((Path(__file__).resolve().parent.parent / 'contract' / 'engine-contract.v1.json').read_text())
ENDPOINTS = CONTRACT['endpoints']


class FakeEngine:
    def __init__(self):
        self.received = {}
        readings = {
            'document': ENDPOINTS['/match']['response']['document'],
            'selfie': ENDPOINTS['/match']['response']['selfie'],
        }

        def read_image(image):
            face = readings[image]
            return SimpleNamespace(
                opened=face['opened'], faces_found=face['facesFound'], detection_score=face['detectionScore'],
                interocular_px=face['interocularPx'], feature=image,
            )

        def inspect(image, kind, expected_name=None, expected_cpf=None):
            self.received['/inspect'] = {'image': image, 'kind': kind, 'expected': {'name': expected_name, 'cpf': expected_cpf}}
            return ENDPOINTS['/inspect']['response']

        def verify(selfie, frames):
            self.received['/liveness'] = {'selfie': selfie, 'frames': [{'challenge': c, 'image': i} for c, i in frames]}
            return ENDPOINTS['/liveness']['response']

        def proximity(selfie, image):
            self.received['/proximity'] = {'selfie': selfie, 'image': image}
            return ENDPOINTS['/proximity']['response']

        self.pipeline = SimpleNamespace(
            read_image=read_image, similarity=lambda *_: ENDPOINTS['/match']['response']['similarity'],
        )
        self.inspector = SimpleNamespace(document_view=lambda image: image, inspect=inspect)
        self.liveness = SimpleNamespace(verify=verify, proximity=proximity)
        self.ocr = SimpleNamespace(request_budget=contextlib.nullcontext)


class EngineContractTest(unittest.TestCase):
    def setUp(self):
        self.engine = FakeEngine()
        self.decoded = []

        def decode_photo(payload, field):
            self.assertEqual(payload[field], CONTRACT['image'])
            self.decoded.append(field)
            return field

        def face_framing(_pipeline, image):
            self.engine.received['/framing'] = {'image': image}
            return ENDPOINTS['/framing']['response']

        def document_regions(image):
            self.engine.received['/document-regions'] = {'image': image}
            return ENDPOINTS['/document-regions']['response']['regions']

        stubs = {
            'framing': types.SimpleNamespace(face_framing=face_framing),
            'document_regions': types.SimpleNamespace(document_regions=document_regions),
        }
        self.patches = [patch.object(match_server, 'decode_photo', decode_photo), patch.dict(sys.modules, stubs)]
        for active in self.patches:
            active.start()
        self.routes = match_server.build_routes(self.engine)

    def tearDown(self):
        for active in reversed(self.patches):
            active.stop()

    def test_contract_version_and_routes_match(self):
        self.assertEqual(CONTRACT['version'], 1)
        self.assertEqual(sorted(self.routes), sorted(ENDPOINTS))

    def test_match_answers_with_the_contract_shape(self):
        response = self.routes['/match'](ENDPOINTS['/match']['request'])
        self.assertEqual(response, ENDPOINTS['/match']['response'])
        self.assertEqual(sorted(self.decoded), ['document', 'selfie'])

    def test_document_regions_answers_with_the_contract_shape(self):
        response = self.routes['/document-regions'](ENDPOINTS['/document-regions']['request'])
        self.assertEqual(response, ENDPOINTS['/document-regions']['response'])

    def test_every_route_reads_the_fields_the_node_client_sends(self):
        for path in ('/framing', '/proximity', '/document-regions', '/inspect', '/liveness'):
            with self.subTest(path=path):
                request = ENDPOINTS[path]['request']
                self.routes[path](request)
                received = self.engine.received[path]
                images = {key for key, value in request.items() if value == CONTRACT['image']}
                self.assertEqual({key for key in received if received[key] == key}, images)
                for key, value in request.items():
                    if key == 'frames':
                        self.assertEqual(
                            [frame['challenge'] for frame in received['frames']],
                            [frame['challenge'] for frame in value],
                        )
                    elif key not in images:
                        self.assertEqual(received[key], value)


if __name__ == '__main__':
    unittest.main()
