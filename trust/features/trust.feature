# Scenarios for Part 5, trust service. Source: .kiro/specs/part-5-trust/design.md sections 3.2 and 4.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, same rule as scripts/check-docs.mjs).
# This file holds the scenarios of batch 5.2 (training pipeline, workflow artifacts, metrics fields).
# The scenarios of the text checks, models endpoint and red-team list are added by batches 5.3 and 5.4.

Feature: Trust service, training pipeline and metrics.json

  @F-TRU-10 @T-TRU-025
  Scenario: Pipeline writes metrics
    Given the pipeline runs on small fixture data
    When it finishes
    Then metrics.json validates against its schema

  @F-TRU-10 @T-TRU-026
  Scenario: Baseline is reported
    Given a fixture test split
    When metrics are computed
    Then baseline precision, recall and F1 are present

  @F-TRU-10 @T-TRU-027
  Scenario: Negative result is kept
    Given a model that scores below its baseline
    When metrics are computed
    Then the entry says beats_baseline false and is not removed

  @NF-CI-03 @T-CI-004
  Scenario: Artifacts are declared
    Given the training workflow file
    When its steps are listed
    Then an upload step exists and no commit or push step exists

  @NF-ML-01 @T-ML-001
  Scenario: Report fields
    Given metrics.json
    When it is validated
    Then every model has metrics and a baseline
