# standard imports
import argparse
import json
import os
from unittest.mock import MagicMock, patch

# lib imports
import pytest

# module under test — imported after patching module-level globals
import src.update_db as udb


def _make_args(tmp_path, **overrides):
    """Return a minimal args Namespace."""
    ns = argparse.Namespace(
        out_dir=str(tmp_path / 'out'),
        indent=None,
        test_mode=False,
        test_limit=1000,
        youtube_api_key='fake_yt_key',
    )
    for k, v in overrides.items():
        setattr(ns, k, v)
    return ns


def test_igdb_authorization(requests_mock):
    requests_mock.post(
        'https://id.twitch.tv/oauth2/token',
        json={'access_token': 'tok123', 'expires_in': 3600},
    )
    result = udb.igdb_authorization(client_id='cid', client_secret='csec')
    assert result['access_token'] == 'tok123'
    assert requests_mock.last_request.method == 'POST'


@pytest.mark.parametrize('indent', [None, 4])
def test_write_json_files(tmp_path, indent, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path, indent=indent))
    data = {'key': 'value', 'num': 42}
    file_path = str(tmp_path / 'test_dir' / 'myfile')

    udb.write_json_files(file_path=file_path, data=data)

    written = json.loads((tmp_path / 'test_dir' / 'myfile.json').read_text())
    assert written == data


def test_write_json_files_creates_directory(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    nested = str(tmp_path / 'a' / 'b' / 'c' / 'file')
    udb.write_json_files(file_path=nested, data={'x': 1})
    assert (tmp_path / 'a' / 'b' / 'c' / 'file.json').exists()


@pytest.mark.parametrize('test_mode,test_limit,expected_count', [
    (False, 1000, 3),
    (True, 2, 2),
])
def test_fetch_endpoint_pagination(tmp_path, test_mode, test_limit, expected_count, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path, test_mode=test_mode, test_limit=test_limit))

    page1 = json.dumps([{'id': 1, 'name': 'A'}, {'id': 2, 'name': 'B'}]).encode()
    page2 = json.dumps([{'id': 3, 'name': 'C'}]).encode()
    empty = json.dumps([]).encode()

    mock_wrapper = MagicMock()
    mock_wrapper.api_request.side_effect = [page1, page2, empty]
    monkeypatch.setattr(udb, 'wrapper', mock_wrapper)

    result = udb._fetch_endpoint(
        endpoint='games',
        fields=['name'],
        limit=2,
        test_mode=test_mode,
        test_limit=test_limit,
    )

    assert len(result) == expected_count


def test_fetch_endpoint_http_retry(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))

    good_page = json.dumps([{'id': 1, 'name': 'X'}]).encode()
    empty = json.dumps([]).encode()

    mock_wrapper = MagicMock()
    mock_wrapper.api_request.side_effect = [
        __import__('requests').exceptions.HTTPError('429'),
        good_page,
        empty,
    ]
    monkeypatch.setattr(udb, 'wrapper', mock_wrapper)

    with patch('src.update_db.time.sleep') as mock_sleep:
        result = udb._fetch_endpoint(
            endpoint='games',
            fields=['name'],
            limit=500,
            test_mode=False,
            test_limit=1000,
        )

    mock_sleep.assert_called_once_with(1)
    assert 1 in result


def test_fetch_all_endpoints_writes_all_json_only_when_flagged(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))

    mock_wrapper = MagicMock()
    mock_wrapper.api_request.return_value = json.dumps([]).encode()
    monkeypatch.setattr(udb, 'wrapper', mock_wrapper)

    request_dict = {
        'characters': {'fields': ['name'], 'write_all': True},
        'games': {'fields': ['name'], 'write_all': False},
    }

    with patch('src.update_db.write_json_files') as mock_write:
        udb._fetch_all_endpoints(
            request_dict=request_dict,
            limit=500,
            test_mode=False,
            test_limit=1000,
        )

    assert mock_write.call_count == 1
    written_path = mock_write.call_args[1]['file_path']
    assert 'characters' in written_path
    assert 'all' in written_path


def test_append_characters_to_games():
    full_dict = {
        'games': {
            1: {'id': 1, 'name': 'Halo'},
        },
        'characters': {
            99: {'id': 99, 'name': 'Chief', 'mug_shot': {'url': '//x'}, 'games': [1]},
        },
    }
    request_dict = {
        'games': {
            'fields': ['name'],
            'write_all': False,
            'append': {
                'characters': {
                    'fields': ['id', 'name', 'mug_shot'],
                },
            },
        },
    }

    udb._append_related_items(full_dict=full_dict, request_dict=request_dict)

    assert 'characters' in full_dict['games'][1]
    assert full_dict['games'][1]['characters'][0]['name'] == 'Chief'
    assert full_dict['games'][1]['characters'][0]['mug_shot'] == {'url': '//x'}


def test_append_second_item_to_existing_list():
    """When the list already exists in the dest, append without reinitialising."""
    full_dict = {
        'games': {
            1: {'id': 1, 'name': 'Halo', 'characters': [{'id': 1, 'name': 'Existing'}]},
        },
        'characters': {
            99: {'id': 99, 'name': 'Chief', 'games': [1]},
        },
    }
    request_dict = {
        'games': {
            'fields': ['name'],
            'write_all': False,
            'append': {'characters': {'fields': ['id', 'name']}},
        },
    }

    udb._append_related_items(full_dict=full_dict, request_dict=request_dict)

    assert len(full_dict['games'][1]['characters']) == 2


def test_append_games_to_platforms():
    full_dict = {
        'platforms': {
            6: {'id': 6, 'name': 'PC'},
        },
        'games': {
            1: {'id': 1, 'name': 'Halo', 'cover': None, 'release_dates': [], 'platforms': [6]},
        },
    }
    request_dict = {
        'platforms': {
            'fields': ['name'],
            'write_all': True,
            'append': {
                'games': {
                    'fields': ['id', 'name', 'cover', 'release_dates'],
                },
            },
        },
    }

    udb._append_related_items(full_dict=full_dict, request_dict=request_dict)

    assert 'games' in full_dict['platforms'][6]
    assert full_dict['platforms'][6]['games'][0]['name'] == 'Halo'


def test_append_skips_missing_dest():
    full_dict = {
        'games': {},
        'characters': {
            1: {'id': 1, 'name': 'X', 'games': [999]},
        },
    }
    request_dict = {
        'games': {
            'fields': ['name'],
            'write_all': False,
            'append': {'characters': {'fields': ['id', 'name']}},
        },
    }
    udb._append_related_items(full_dict=full_dict, request_dict=request_dict)
    assert full_dict['games'] == {}


def test_append_skips_source_with_no_endpoint_key():
    """Source item missing the endpoint key (e.g. character with no 'games') is skipped."""
    full_dict = {
        'games': {1: {'id': 1, 'name': 'Halo'}},
        'characters': {
            99: {'id': 99, 'name': 'Chief'},  # no 'games' key
        },
    }
    request_dict = {
        'games': {
            'fields': ['name'],
            'write_all': False,
            'append': {'characters': {'fields': ['id', 'name']}},
        },
    }
    udb._append_related_items(full_dict=full_dict, request_dict=request_dict)
    assert 'characters' not in full_dict['games'][1]


def test_append_skips_endpoint_without_append_key():
    full_dict = {'characters': {1: {'id': 1, 'name': 'X'}}}
    request_dict = {
        'characters': {'fields': ['name'], 'write_all': True},
    }
    udb._append_related_items(full_dict=full_dict, request_dict=request_dict)


def test_add_platform_game_counts(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    full_dict = {
        'platforms': {
            6: {'id': 6, 'name': 'PC', 'games': [{'id': 1}, {'id': 2}]},
            48: {'id': 48, 'name': 'PS4'},
        },
    }

    with patch('src.update_db.write_json_files') as mock_write:
        udb._add_platform_game_counts(full_dict=full_dict)

    assert full_dict['platforms'][6]['game_count'] == 2
    assert full_dict['platforms'][48]['game_count'] == 0
    mock_write.assert_called_once()
    # Verify the 'games' list is excluded from the summary written to all.json
    written_data = mock_write.call_args.kwargs['data']
    assert 'games' not in written_data[6]
    assert 'games' not in written_data[48]
    assert written_data[6]['game_count'] == 2
    assert written_data[6]['name'] == 'PC'


@pytest.mark.parametrize('name,expected_bucket', [
    ('Halo', 'ha'),
    ('123 Game', '12'),
    ('  !!  Special', '@'),
    ('A', 'a'),
])
def test_build_buckets_bucket_names(name, expected_bucket):
    full_dict = {
        'games': {1: {'id': 1, 'name': name}},
    }
    buckets, _ = udb._build_buckets_and_collect_videos(full_dict=full_dict)
    assert expected_bucket in buckets
    assert 1 in buckets[expected_bucket]


def test_build_buckets_deduplicates_videos():
    full_dict = {
        'games': {
            1: {'id': 1, 'name': 'Alpha', 'videos': [
                {'video_id': 'vid1'},
                {'video_id': 'vid2'},
            ]},
            2: {'id': 2, 'name': 'Beta', 'videos': [
                {'video_id': 'vid1'},
            ]},
        },
    }
    _, all_videos = udb._build_buckets_and_collect_videos(full_dict=full_dict)
    assert all_videos.count('vid1') == 1
    assert 'vid2' in all_videos


def test_build_buckets_no_videos():
    full_dict = {'games': {1: {'id': 1, 'name': 'Silent'}}}
    _, all_videos = udb._build_buckets_and_collect_videos(full_dict=full_dict)
    assert all_videos == []


def test_build_localized_buckets_by_region_and_unicode_prefix():
    full_dict = {'games': {
        1: {'name': 'The Legend', 'game_localizations': [
            {'name': 'ゼルダの伝説', 'region': {'identifier': 'JP'}},
            {'name': 'La Légende', 'region': {'identifier': 'fr-FR'}},
        ]},
        2: {'name': 'Another Game', 'game_localizations': [
            {'name': 'ゼルダ II', 'region': {'identifier': 'jp'}},
        ]},
        3: {'name': 'No Translation'},
    }}

    assert udb._build_localized_buckets(full_dict) == {
        'jp': {'ゼル': {1: {'name': 'ゼルダの伝説'}, 2: {'name': 'ゼルダ II'}}},
        'fr-fr': {'la': {1: {'name': 'La Légende'}}},
    }


def test_build_localized_buckets_skips_incomplete_or_unsafe_entries():
    full_dict = {'games': {1: {'name': 'Original', 'game_localizations': [
        {'name': '', 'region': {'identifier': 'jp'}},
        {'name': 'Title', 'region': {'identifier': '../outside'}},
        {'name': 'Title', 'region': 7},
        {'name': 'Title', 'region': {}},
        {'name': '!!!', 'region': {'identifier': 'jp'}},
    ]}}}

    assert udb._build_localized_buckets(full_dict) == {'jp': {'@': {1: {'name': '!!!'}}}}


@pytest.mark.parametrize(('uid', 'shard'), [
    ('1', '6b'),
    ('10', '4a'),
    ('20', 'f5'),
    ('30', '62'),
    ('40', 'd5'),
    ('50', '1a'),
    ('60', '39'),
    ('70', 'ff'),
    ('80', '48'),
    ('90', '69'),
    ('100', 'ad'),
    ('400', '26'),
    ('5560', '26'),
    ('1207664643', '78'),
    ('4294967295', 'f8'),
    ('18446744073709551615', '2c'),
])
def test_store_id_shard_known_sha256_vectors(uid, shard):
    assert udb._store_id_shard(uid) == shard


def test_store_id_index_keeps_duplicates_and_ignores_untrusted_ids():
    def link(source_id, uid):
        return {'external_game_source': {'id': source_id}, 'uid': uid}

    full_dict = {'games': {
        71: {'id': 71, 'external_games': [
            link(1, '400'), link(1, '400'), link(1, '656'), link(5, '1207664643'),
            link(1, '0'), link(1, '0400'), link(1, '４００'), link(1, '../400'),
            link(1, '4０0'), link(5, '4٠٠'),  # Unicode digits after an ASCII first digit are invalid too.
            link(1, '4294967295'), link(5, '18446744073709551615'),
            link(1, '4294967296'), link(5, '18446744073709551616'), link(26, '400'),
            link(True, '400'), link('1', '400'), link(1, 400), link(1, '-1'),
            link(1, '400 '), {'external_game_source': 1, 'uid': '400'}, None, {},
        ]},
        7: {'id': 7, 'external_games': [link(1, '400'), link(5, '1207664643')]},
        99: {'id': 99, 'external_games': None},
        0: {'id': 0, 'external_games': [link(1, '400')]},
        1: {'id': True, 'external_games': [link(1, '400')]},
        100: {'id': 101, 'external_games': [link(1, '400')]},
        '71': {'id': 71, 'external_games': [link(1, '400')]},
        102: None,
        103: {'id': 103, 'external_games': {'id': 1}},
    }}
    index = udb._build_store_id_index(full_dict)
    assert index == {
        'steam': {
            '26': {'400': [7, 71]},
            'd6': {'656': [71]},
            'f8': {'4294967295': [71]},
        },
        'gog': {
            '78': {'1207664643': [7, 71]},
            '2c': {'18446744073709551615': [71]},
        },
    }


@pytest.mark.parametrize('test_mode', [False, True])
def test_write_store_id_index_includes_manifest_empty_shards_and_collisions(tmp_path, monkeypatch, test_mode):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path, test_mode=test_mode))
    full_dict = {'games': {
        71: {'id': 71, 'external_games': [
            {'external_game_source': {'id': 1}, 'uid': '400'},
            {'external_game_source': {'id': 1}, 'uid': '5560'},
        ]},
        7: {'id': 7, 'external_games': [{'external_game_source': {'id': 1}, 'uid': '400'}]},
        99: {'id': 99, 'name': 'No native link'},
    }}
    udb._write_store_id_index(full_dict)
    root = tmp_path / 'out' / 'store-index' / 'v1'
    manifest = json.loads((root / 'manifest.json').read_text())
    assert manifest == {
        'schema_version': 1,
        'shards_per_store': 256,
        'shard_algorithm': 'uid-sha256-first-byte-hex',
        'partial': test_mode,
        'stores': {
            'steam': {'external_game_source_id': 1, 'uid_count': 2},
            'gog': {'external_game_source_id': 5, 'uid_count': 0},
        },
    }
    assert len(list((root / 'steam').glob('*.json'))) == 256
    assert len(list((root / 'gog').glob('*.json'))) == 256
    # Two games claim UID 400, and UID 5560 shares its SHA-256 first byte.
    assert json.loads((root / 'steam' / '26.json').read_text()) == {'400': [7, 71], '5560': [71]}
    assert json.loads((root / 'steam' / '00.json').read_text()) == {}
    assert json.loads((root / 'gog' / '26.json').read_text()) == {}


def test_store_id_index_is_deterministic_and_replaces_stale_shards(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    links = [
        {'external_game_source': {'id': 1}, 'uid': '5560'},
        {'external_game_source': {'id': 1}, 'uid': '400'},
        {'external_game_source': {'id': 1}, 'uid': '400'},
    ]
    games = {71: {'id': 71, 'external_games': links}, 7: {'id': 7, 'external_games': links[:1]}}
    udb._write_store_id_index({'games': games})
    root = tmp_path / 'out' / 'store-index' / 'v1'
    shard = root / 'steam' / '26.json'
    initial = {file.relative_to(root): file.read_bytes() for file in root.rglob('*.json')}
    assert json.loads(initial[shard.relative_to(root)]) == {'400': [71], '5560': [7, 71]}

    reversed_games = {
        game_id: {**game, 'external_games': list(reversed(game['external_games']))}
        for game_id, game in reversed(games.items())
    }
    udb._write_store_id_index({'games': reversed_games})
    assert initial == {file.relative_to(root): file.read_bytes() for file in root.rglob('*.json')}

    udb._write_store_id_index({'games': {}})
    assert json.loads(shard.read_text()) == {}
    manifest = json.loads((root / 'manifest.json').read_text())
    assert manifest['stores']['steam']['uid_count'] == 0


def test_get_data_writes_all_titles_without_game_details(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    games = {
        20326: {'id': 20326, 'name': 'Deliver Us the Moon'},
        102584: {'id': 102584, 'name': 'Dying Light 2: Stay Human'},
        42: {'id': 42, 'name': 'ゼルダの伝説'},
        43: {'id': 43, 'name': 'ゼルダの伝説'},
    }
    with patch('src.update_db._fetch_all_endpoints', return_value={'games': games, 'platforms': {}}), \
         patch('src.update_db._append_related_items'), \
         patch('src.update_db._resolve_video_groups', return_value=[]):
        udb.get_data()

    titles = json.loads((tmp_path / 'out' / 'game-titles.json').read_text())
    assert titles == {str(game_id): game['name'] for game_id, game in games.items()}


def test_get_data_writes_localized_buckets_without_changing_legacy_files(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    game = {
        'id': 1,
        'name': 'The Legend',
        'external_games': [{'external_game_source': {'id': 1}, 'uid': '400'}],
        'cover': {'url': '//images.igdb.com/igdb/image/upload/t_thumb/original.jpg'},
        'game_localizations': [{
            'name': 'ゼルダの伝説',
            'cover': {'url': '//images.igdb.com/igdb/image/upload/t_thumb/localized.jpg'},
            'region': {'identifier': 'jp'},
        }],
    }
    full_dict = {'games': {1: game}, 'platforms': {}}

    with patch('src.update_db._fetch_all_endpoints', return_value=full_dict) as fetch, \
         patch('src.update_db._append_related_items'), \
         patch('src.update_db._resolve_video_groups', return_value=[]):
        udb.get_data()

    assert fetch.call_count == 1
    fields = fetch.call_args.kwargs['request_dict']['games']['fields']
    assert 'game_localizations.cover.url' in fields
    assert 'game_localizations.name' in fields
    assert 'game_localizations.region.identifier' in fields

    output = tmp_path / 'out'
    assert json.loads((output / 'game-titles.json').read_text()) == {'1': 'The Legend'}
    assert json.loads((output / 'buckets' / 'th.json').read_text()) == {'1': {'name': 'The Legend'}}
    assert json.loads((output / 'buckets' / 'localized' / 'jp' / 'ゼル.json').read_text()) == {
        '1': {'name': 'ゼルダの伝説'},
    }
    assert json.loads((output / 'store-index' / 'v1' / 'steam' / '26.json').read_text()) == {'400': [1]}
    written_game = json.loads((output / 'games' / '1.json').read_text())
    assert written_game['name'] == 'The Legend'
    assert written_game['cover'] == game['cover']
    assert written_game['game_localizations'] == game['game_localizations']
    assert written_game['external_games'] == game['external_games']


def test_resolve_video_groups_no_cache(tmp_path):
    cache = str(tmp_path / 'cache' / 'vg.json')
    all_videos = [f'v{i}' for i in range(5)]

    groups = udb._resolve_video_groups(all_videos=all_videos, cache_file=cache, group_size=2)

    assert groups == [['v0', 'v1'], ['v2', 'v3'], ['v4']]
    assert os.path.isfile(cache)
    saved = json.loads(open(cache).read())
    assert saved == groups


def test_resolve_video_groups_with_cache_keeps_valid_filters_stale(tmp_path):
    cache = str(tmp_path / 'cache' / 'vg.json')
    os.makedirs(os.path.dirname(cache))

    cached = [['v0', 'v1'], ['old', 'v2']]
    with open(cache, 'w') as f:
        json.dump(cached, f)

    all_videos = ['v0', 'v1', 'v2', 'v3']

    groups = udb._resolve_video_groups(all_videos=all_videos, cache_file=cache, group_size=50)

    assert ['v0', 'v1'] in groups
    for g in groups:
        assert 'old' not in g
    all_in_groups = [v for g in groups for v in g]
    assert 'v3' in all_in_groups


def test_fetch_youtube_metadata(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    full_dict = {'videos': {}}

    yt_response = {
        'items': [
            {'id': 'abc', 'snippet': {'title': 'Trailer', 'thumbnails': {'default': {'url': '//t.jpg', 'width': 120}}}},
        ]
    }

    with patch('src.update_db.get_youtube', return_value=yt_response):
        udb._fetch_youtube_metadata(full_dict=full_dict, all_video_groups=[['abc']])

    assert 'abc' in full_dict['videos']
    assert full_dict['videos']['abc']['snippet']['title'] == 'Trailer'


def test_fetch_youtube_metadata_handles_missing_items_key(tmp_path, capsys, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    full_dict = {'videos': {}}

    with patch('src.update_db.get_youtube', return_value={'error': 'quota exceeded'}):
        udb._fetch_youtube_metadata(full_dict=full_dict, all_video_groups=[['abc']])

    captured = capsys.readouterr()
    assert 'KeyError' in captured.out
    assert full_dict['videos'] == {}


def test_enrich_game_videos():
    full_dict = {
        'games': {
            1: {
                'name': 'Halo',
                'videos': [{'video_id': 'abc', 'name': 'Trailer'}],
            },
        },
        'videos': {
            'abc': {
                'id': 'abc',
                'snippet': {
                    'title': 'Halo Trailer',
                    'thumbnails': {
                        'default': {'url': '//small.jpg', 'width': 120},
                        'high': {'url': '//big.jpg', 'width': 480},
                        'null_thumb': None,
                    },
                },
            },
        },
    }

    udb._enrich_game_videos(full_dict=full_dict)

    video = full_dict['games'][1]['videos'][0]
    assert video['url'] == 'https://www.youtube.com/watch?v=abc'
    assert video['title'] == 'Halo Trailer'
    assert video['thumb'] == '//big.jpg'


def test_enrich_game_videos_skips_missing_video_id():
    full_dict = {
        'games': {
            1: {'name': 'Game', 'videos': [{'video_id': 'missing_id'}]},
        },
        'videos': {},
    }
    udb._enrich_game_videos(full_dict=full_dict)
    assert 'url' not in full_dict['games'][1]['videos'][0]


def test_enrich_game_videos_skips_games_with_no_videos():
    full_dict = {
        'games': {1: {'name': 'No Videos'}},
        'videos': {},
    }
    udb._enrich_game_videos(full_dict=full_dict)


def test_get_youtube(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path, youtube_api_key='yt_key_123'))

    mock_response = MagicMock()
    mock_response.json.return_value = {'items': []}

    mock_session = MagicMock()
    mock_session.get.return_value = mock_response

    with patch('src.update_db.requests_cache.CachedSession', return_value=mock_session):
        result = udb.get_youtube(video_ids=['abc', 'def'])

    assert result == {'items': []}
    called_url = mock_session.get.call_args[1]['url']
    assert 'abc,def' in called_url
    assert 'yt_key_123' in called_url


def test_write_stats(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))
    full_dict = {
        'characters': {1: {}, 2: {}, 3: {}},
        'games': {10: {}, 20: {}},
        'videos': {'abc': {}, 'def': {}},
    }

    with patch('src.update_db.write_json_files') as mock_write:
        udb._write_stats(full_dict=full_dict)

    mock_write.assert_called_once()
    call_kwargs = mock_write.call_args[1]
    assert 'stats' in call_kwargs['file_path']
    assert call_kwargs['data'] == {'characters': 3, 'games': 2, 'videos': 2}


def test_get_platform_cross_reference(tmp_path, monkeypatch):
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))

    with patch('src.update_db.write_json_files') as mock_write:
        udb.get_platform_cross_reference()

    mock_write.assert_called_once()
    call_kwargs = mock_write.call_args[1]
    assert 'cross-reference' in call_kwargs['file_path']
    assert call_kwargs['data'] is udb.platforms.cross_reference


def test_get_data_orchestration(tmp_path, monkeypatch):
    """get_data() calls all helpers in order with correct data flow."""
    monkeypatch.setattr(udb, 'args', _make_args(tmp_path))

    mock_full_dict = {
        'games': {1: {'id': 1, 'name': 'TestGame'}},
        'platforms': {6: {'id': 6, 'name': 'PC'}},
    }

    with patch('src.update_db._fetch_all_endpoints', return_value=mock_full_dict) as m_fetch, \
         patch('src.update_db._append_related_items') as m_append, \
         patch('src.update_db._add_platform_game_counts') as m_counts, \
         patch('src.update_db._build_buckets_and_collect_videos',
               return_value=({'ha': {1: {'name': 'TestGame'}}}, ['vid1'])) as m_buckets, \
         patch('src.update_db._resolve_video_groups', return_value=[['vid1']]) as m_vgroups, \
         patch('src.update_db._fetch_youtube_metadata') as m_yt, \
         patch('src.update_db._enrich_game_videos') as m_enrich, \
         patch('src.update_db._write_stats') as m_stats, \
         patch('src.update_db.write_json_files') as m_write:
        udb.get_data()

    m_fetch.assert_called_once()
    m_append.assert_called_once()
    m_counts.assert_called_once()
    m_buckets.assert_called_once()
    m_vgroups.assert_called_once()
    m_yt.assert_called_once()
    m_enrich.assert_called_once()
    m_stats.assert_called_once()
    assert m_write.call_count >= 2  # bucket files + individual files


def test_main_raises_on_missing_secrets(tmp_path):
    """main() raises SystemExit when required secrets are absent."""
    with patch('src.update_db.argparse.ArgumentParser.parse_args') as mock_parse:
        mock_parse.return_value = argparse.Namespace(
            out_dir=str(tmp_path),
            indent_json=False,
            twitch_client_id=None,
            twitch_client_secret=None,
            youtube_api_key=None,
            test_mode=False,
            test_limit=1000,
        )
        with pytest.raises(SystemExit):
            udb.main()


def test_main_success(tmp_path):
    """main() sets args/wrapper globals and runs update functions."""
    with patch('src.update_db.argparse.ArgumentParser.parse_args') as mock_parse, \
         patch('src.update_db.igdb_authorization', return_value={'access_token': 'tok'}) as m_auth, \
         patch('src.update_db.IGDBWrapper') as m_wrapper_cls, \
         patch('src.update_db.get_data') as m_get_data, \
         patch('src.update_db.get_platform_cross_reference') as m_xref:
        mock_parse.return_value = argparse.Namespace(
            out_dir=str(tmp_path),
            indent_json=False,
            twitch_client_id='cid',
            twitch_client_secret='csec',
            youtube_api_key='yt',
            test_mode=False,
            test_limit=1000,
        )
        udb.main()

    m_auth.assert_called_once_with(client_id='cid', client_secret='csec')
    m_wrapper_cls.assert_called_once()
    m_get_data.assert_called_once()
    m_xref.assert_called_once()
