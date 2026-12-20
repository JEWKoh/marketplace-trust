"""K-5.2.1: the Hugging Face parquet URL is taken from the dataset viewer /parquet answer, never built by hand. No network."""
import pytest

from training import datasets

BASE = "https://huggingface.co/datasets/{id}/resolve/refs%2Fconvert%2Fparquet/{config}/{split}/{shard}.parquet"


def entry(config: str, split: str, shard: str = "0000", dataset: str = "owner/name", url: str | None = None) -> dict[str, object]:
    return {
        "dataset": dataset,
        "config": config,
        "split": split,
        "url": url or BASE.format(id=dataset, config=config, split=split, shard=shard),
    }


def test_the_first_shard_of_the_split_is_returned() -> None:
    payload = {"parquet_files": [entry("default", "train", "0001"), entry("default", "train", "0000"), entry("default", "test")]}
    assert datasets.parquet_url_for(payload, "train") == BASE.format(id="owner/name", config="default", split="train", shard="0000")


def test_the_config_name_is_not_hard_coded() -> None:
    payload = {"parquet_files": [entry("amazon_polarity", "train"), entry("amazon_polarity", "test")]}
    assert datasets.parquet_url_for(payload, "test") == BASE.format(id="owner/name", config="amazon_polarity", split="test", shard="0000")


def test_two_configs_for_one_split_are_an_error_that_names_them() -> None:
    payload = {"parquet_files": [entry("alpha", "train"), entry("beta", "train")]}
    with pytest.raises(ValueError, match="alpha") as caught:
        datasets.parquet_url_for(payload, "train")
    assert "beta" in str(caught.value)


def test_a_missing_split_is_an_error() -> None:
    payload = {"parquet_files": [entry("default", "train")]}
    with pytest.raises(ValueError, match="test"):
        datasets.parquet_url_for(payload, "test")


@pytest.mark.parametrize(
    "url",
    [
        "https://evil.example.com/datasets/owner/name/resolve/refs%2Fconvert%2Fparquet/default/train/0000.parquet",
        "http://huggingface.co/datasets/owner/name/resolve/refs%2Fconvert%2Fparquet/default/train/0000.parquet",
        "https://huggingface.co.evil.example.com/a/0000.parquet",
        "https://user@evil.example.com/a/0000.parquet",
        "ftp://huggingface.co/a/0000.parquet",
    ],
)
def test_a_foreign_host_or_a_plain_scheme_is_never_returned(url: str) -> None:
    payload = {"parquet_files": [entry("default", "train", url=url)]}
    with pytest.raises(ValueError, match="huggingface.co"):
        datasets.parquet_url_for(payload, "train")


def test_a_failed_download_names_the_full_url_and_the_status(monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:  # type: ignore[no-untyped-def]
    import urllib.error
    import urllib.request

    url = "https://huggingface.co/datasets/owner/name/resolve/refs%2Fconvert%2Fparquet/default/train/0000.parquet"

    def refuse(self, fullurl, *args, **kwargs):  # type: ignore[no-untyped-def]
        raise urllib.error.HTTPError(fullurl, 404, "Not Found", {}, None)  # type: ignore[arg-type]

    monkeypatch.setattr(urllib.request.OpenerDirector, "open", refuse)
    with pytest.raises(RuntimeError) as caught:
        datasets.download(url, tmp_path / "x.parquet")
    assert url in str(caught.value)
    assert "404" in str(caught.value)
