# Part 9: Proof: design

Format: FRAMEWORK.md sections 2.1 to 2.4 and SPEC.md section 24: four sections (1 overview and flow, 2 interfaces, 3 functional test specs, 4 technical test specs), each test row pointing to a K task. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Overview and flow

This Part proves the whole system. It adds the Playwright flows and axe checks that run in GitHub Actions against all seven services on a real PostgreSQL, takes one screenshot for each of the 12 steps of the proof script in SPEC.md section 23 and uploads the screenshots and `metrics.json` as workflow artifacts. The owner commits them to `docs/proof/`. Nothing has run yet.

Out of scope: hosting, a public site, any claim that is not backed by a file in `docs/proof/`.

## 2. Interfaces

### 2.1 Contents

| Path | Content | Batch |
|---|---|---|
| .github/workflows/ | `e2e.yml` | 9.2 |
| tests/e2e/ | Playwright flows and axe checks | 9.2 |
| docs/proof/ | Screenshots and metrics.json committed by the owner later | 9.3 |

### 2.2 Trust boundaries

The e2e workflow gets `permissions: contents read`, no secrets and no deploy step. It generates its own tokens at run time (NF-CI-01). The step that calls an internal endpoint without a token expects 401 E_SERVICE_AUTH.

## 3. Functional test specs

### 3.1 F table

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| NF-A11Y-05 | Automated axe checks | tests/features/platform.feature | 9 |
| NF-DOC-04 | Proof artifacts | tests/features/platform.feature | 9 |
| NF-TST-04 | End-to-end flows | tests/features/platform.feature | 9 |
| NF-DOC-05 | Proof script is followed | tests/features/platform.feature | 9 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| NF-A11Y-05 | Axe on all pages | all pages | axe runs | no violations are reported | K-9.2.2 |
| NF-DOC-04 | Screenshots are uploaded | the e2e workflow file | its steps are read | an upload step for the screenshots exists and no commit or push step exists | K-9.2.2 |
| NF-DOC-04 | Fraud caption says synthetic | a README fixture with a fraud figure and no word synthetic in its caption | the proof check runs | it fails | K-9.2.2 |
| NF-TST-04 | All flows pass | all services running | the flows run | every flow passes | K-9.2.2 |
| NF-DOC-05 | Every step has a screenshot | the step table in SPEC.md section 23 and the e2e configuration | the proof check compares them | the 12 step names match in order | K-9.2.2 |
| NF-DOC-05 | README links the proof script | the README | the proof check runs | it links SPEC.md section 23 | K-9.2.2 |

## 4. Technical test specs

| T-ID | F-ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|---|
| T-A11Y-008 | NF-A11Y-05 | e2e | Playwright, all services | Axe on all pages | no violations are reported | K-9.2.1 |
| T-DOC-006 | NF-DOC-04 | unit | repository module | Screenshots are uploaded | an upload step for the screenshots exists and no commit or push step exists | K-9.2.1 |
| T-DOC-007 | NF-DOC-04 | unit | repository module | Fraud caption says synthetic | it fails | K-9.2.1 |
| T-TST-004 | NF-TST-04 | e2e | Playwright, all services | All flows pass | every flow passes | K-9.2.1 |
| T-DOC-008 | NF-DOC-05 | unit | repository module | Every step has a screenshot | the 12 step names match in order | K-9.2.1 |
| T-DOC-009 | NF-DOC-05 | unit | repository module | README links the proof script | it links SPEC.md section 23 | K-9.2.1 |
