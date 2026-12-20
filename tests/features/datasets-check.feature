# Scenarios for the dataset re-check gate (START step 4 of Part 5, DATA.md, K-5.2.1 gate).
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs).
# The T-IDs are new and belong to the gate script only. The T-TRU-025..027 of the training pipeline stay free.

Feature: Dataset re-check against the claims in DATA.md

  @F-TRU-10 @T-TRU-091
  Scenario: Matching licence, rows and source pass
    Given the claims of a dataset in DATA.md
    And a fetched payload with the same licence, row counts and a reachable source URL
    When the script compares them
    Then there is no difference

  @F-TRU-10 @T-TRU-092
  Scenario: A different licence fails
    Given the claims of a dataset in DATA.md
    And a fetched payload with another licence
    When the script compares them
    Then the licence is reported as a difference

  @F-TRU-10 @T-TRU-093
  Scenario: A different row count or a missing split fails
    Given the claims of a dataset in DATA.md
    And a fetched payload with another row count or a missing split
    When the script compares them
    Then the row difference is reported

  @F-TRU-10 @T-TRU-094
  Scenario: An unreachable source URL fails
    Given the claims of a dataset in DATA.md
    And a fetched payload whose source URL answers with an error
    When the script compares them
    Then the source URL is reported as a difference

  @NF-CI-03 @T-TRU-095
  Scenario: The check workflow is read-only and changes nothing
    Given the dataset check workflow file
    When its steps are listed
    Then it can be started by hand, has no secrets, no push and no write permission
