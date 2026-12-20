"""F-TRU-08, SPEC.md section 14: the training code uses the model settings of the spec (K-5.2.2 review)."""
from pathlib import Path

import pytest

from model_fixtures import MODEL_NAMES, build_models

MAX_TERMS = {"sentiment": 20000, "toxicity": 20000, "spam": 5000, "injection": 5000}


@pytest.mark.parametrize("name", MODEL_NAMES)
def test_trained_text_model_uses_word_pairs_sublinear_tf_and_the_term_cap(tmp_path: Path, name: str) -> None:
    document = build_models(tmp_path)[name]
    assert document["ngram_range"] == [1, 2]
    assert document["sublinear_tf"] is True
    assert document["lowercase"] is True
    vocabulary = document["vocabulary"]
    assert isinstance(vocabulary, dict)
    assert any(" " in term for term in vocabulary), "no word pair in the vocabulary"
    assert len(vocabulary) <= MAX_TERMS[name]


def test_the_term_cap_is_applied_per_model() -> None:
    from training.text_model import MAX_FEATURES

    assert MAX_FEATURES == MAX_TERMS
