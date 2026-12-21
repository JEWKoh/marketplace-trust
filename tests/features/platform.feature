# Scenarios for Part 1, platform. Source: .kiro/specs/part-1-platform/design.md section 3.2.
# Every scenario has exactly one F-ID or NF-ID tag and one T-ID tag (D-14, checked by scripts/check-docs.mjs).

Feature: Platform skeleton, contracts, check scripts, CI and database setup

  @NF-A11Y-01 @T-A11Y-001
  Scenario: Palette passes
    Given the token file
    When the script runs
    Then every pair meets its ratio

  @NF-A11Y-01 @T-A11Y-002
  Scenario: Script catches a bad pair
    Given a fixture with 2.5 to 1
    When the script runs
    Then it fails

  @NF-COD-02 @T-COD-003
  Scenario: No any
    Given the TypeScript source
    When a script searches for any types
    Then none are found

  @NF-CON-01 @T-CON-001
  Scenario: Valid examples pass
    Given the contracts folder
    When each valid example is parsed
    Then all pass

  @NF-CON-01 @T-CON-002
  Scenario: Invalid examples fail
    Given the contracts folder
    When each invalid example is parsed
    Then all are rejected

  @NF-CON-01 @T-CON-003
  Scenario: Python accepts the same examples
    Given the trust models in pydantic
    When the trust examples are parsed
    Then valid pass and invalid fail

  @NF-DOC-01 @T-DOC-001
  Scenario: Missing image is caught
    Given a README fixture that names a missing image
    When the script runs
    Then it fails

  @NF-DOC-01 @T-DOC-002
  Scenario: Number must come from metrics
    Given a README fixture with a number not in metrics.json
    When the script runs
    Then it fails

  @NF-DOC-02 @T-DOC-003
  Scenario: Orphan T-ID is caught
    Given a fixture with a T-ID that covers two requirements
    When the script runs
    Then it fails

  @NF-DOC-02 @T-DOC-004
  Scenario: Missing task is caught
    Given a fixture with a requirement without a task
    When the script runs
    Then it fails

  @NF-DOC-03 @T-DOC-005
  Scenario: Length check
    Given PROGRESS.md
    When its lines are counted
    Then at most 25

  @NF-LIC-01 @T-LIC-001
  Scenario: Allowed passes
    Given fixtures with MIT and OR expressions
    When the audit runs
    Then it passes

  @NF-LIC-01 @T-LIC-002
  Scenario: Fail closed
    Given fixtures for WITH, UNLICENSED and a missing field
    When the audit runs
    Then each fails

  @NF-LIC-01 @T-LIC-003
  Scenario: Exception is named
    Given a fixture with an LGPL package that has an exception record
    When the audit runs
    Then it passes and lists the exception

  @NF-LIC-03 @T-LIC-005
  Scenario: Pin check
    Given a package file with a caret range
    When the check runs
    Then it fails

  @NF-LIC-03 @T-LIC-006
  Scenario: Install scripts listed
    Given a lockfile with an install script not in the list
    When the check runs
    Then it fails

  @NF-PRC-01 @T-PRC-001
  Scenario: Two services in one commit
    Given a fixture history with such a commit
    When the check runs
    Then it fails

  @NF-TST-01 @T-TST-001
  Scenario: Folders exist
    Given the repository
    When a script checks the test folders
    Then each service and tests/e2e exist when its batch is done

  @NF-TST-02 @T-TST-002
  Scenario: Sleep scan
    Given all test files
    When a script searches for sleep and fixed timeouts
    Then none are found

  @NF-ARC-01 @T-ARC-001
  Scenario: No import across services
    Given a fixture where the identity source imports a file of catalog
    When the boundary check runs
    Then it fails and names the file

  @NF-ARC-01 @T-ARC-002
  Scenario: Contracts and test helpers may be imported
    Given a fixture where a service imports contracts/ and a test helper
    When the boundary check runs
    Then it passes

  @NF-ARC-01 @T-ARC-003
  Scenario: Each service has its own manifest
    Given the repository tree
    When the boundary check runs
    Then every service folder has its own manifest and lockfile

  @NF-ARC-02 @T-ARC-004
  Scenario: Shared never imports features
    Given a fixture where a file in shared imports from a feature
    When the boundary check runs
    Then it fails

  @NF-ARC-02 @T-ARC-005
  Scenario: No dumping-ground names
    Given a fixture with files named utils, helpers, misc and common
    When the boundary check runs
    Then it fails for each

  @NF-AUT-01 @T-AUT-001
  Scenario: Autonomy rules are present
    Given SPEC.md section 14
    When the document check runs
    Then rules 1 to 7 and the hard-stop list are found

  @NF-AUT-01 @T-AUT-002
  Scenario: Stop and wait wording is refused
    Given a fixture with a sentence that waits for approval outside the hard-stop list
    When the document check runs
    Then it fails

  @NF-AUT-02 @T-AUT-003
  Scenario: Ten lines pass and eleven fail
    Given descriptions of 10 and 11 lines
    When the pull request check runs
    Then the first passes and the second fails

  @NF-AUT-02 @T-AUT-004
  Scenario: Noticed line is required
    Given a description without the Noticed, not changed line
    When the pull request check runs
    Then it fails

  @NF-AUT-03 @T-AUT-005
  Scenario: Workflows never merge or push to main
    Given the workflow files and scripts
    When they are read
    Then no merge command, no push to main and no force push is found

  @NF-SEC-13 @T-SEC-024
  Scenario: No literal service URL in source
    Given a fixture with a literal http://127.0.0.1:4002 outside the config folder
    When the boundary check runs
    Then it fails

  @NF-SEC-13 @T-SEC-025
  Scenario: A URL from a request is refused
    Given a fixture that reads a URL from the request object
    When the boundary check runs
    Then it fails

  @NF-SEC-14 @T-SEC-026
  Scenario: eval and new Function are refused
    Given a fixture using eval and new Function
    When the boundary check runs
    Then it fails for each

  @NF-SEC-14 @T-SEC-027
  Scenario: Shell commands and built paths are refused
    Given a fixture importing child_process and a fixture opening a file with a path from input
    When the boundary check runs
    Then it fails for each

  @NF-A11Y-08 @T-A11Y-012
  Scenario: Compliance claim is caught
    Given a fixture saying the site is WCAG compliant
    When the document check runs
    Then it fails

  @NF-DOC-06 @T-DOC-010
  Scenario: Progress file has its fields
    Given a PROGRESS.md with all four fields
    When the document check runs
    Then it passes

  @NF-DOC-06 @T-DOC-011
  Scenario: Missing field is caught
    Given a PROGRESS.md without the next step
    When the document check runs
    Then it fails

  @NF-A11Y-01 @T-A11Y-014
  Scenario: Ratios per text size
    Given a fixture pair at 4.0 to 1 for normal text and 3.2 to 1 for large text
    When the script runs
    Then the normal text pair fails and the large text pair passes

  @NF-CI-01 @T-CI-001
  Scenario: Unpinned action fails
    Given a workflow with a tag reference
    When the check runs
    Then it fails

  @NF-CI-01 @T-CI-002
  Scenario: Permissions are read-only
    Given the workflow files
    When permissions are read
    Then contents is read

  @NF-CI-02 @T-CI-003
  Scenario: Pipeline definition
    Given the workflow file
    When its jobs are listed
    Then build, test, audit and secret-scan jobs exist

  @NF-DAT-01 @T-DAT-001
  Scenario: Role is confined
    Given the catalog role
    When it selects from an identity table
    Then the database refuses with a permission error

  @NF-DAT-01 @T-DAT-002
  Scenario: Roles exist
    Given the setup script has run
    When the roles and schemas are listed
    Then five of each exist

  @NF-DAT-02 @T-DAT-003
  Scenario: Migration check
    Given all migration files
    When a script searches for other schema names and foreign keys
    Then none cross a schema

  @NF-DAT-02 @T-DAT-004
  Scenario: Query check
    Given all service source
    When a script searches for other schema names in SQL
    Then none are found

  @NF-LIC-02 @T-LIC-004
  Scenario: Audit job fails on high
    Given a fixture audit report with a high advisory
    When the check runs
    Then it fails

  @NF-SEC-09 @T-SEC-016
  Scenario: Scan finds a planted token
    Given a fixture file with a fake token
    When the scan runs
    Then it exits with failure and names the file

  @NF-SEC-09 @T-SEC-017
  Scenario: Clean tree passes
    Given the repository
    When the scan runs
    Then it exits successfully

  @NF-ZT-07 @T-ZT-014
  Scenario: Placeholders only
    Given .env.example
    When its values are read
    Then each is a placeholder such as CHANGE_ME

  @NF-ZT-07 @T-ZT-015
  Scenario: No public token variable
    Given the web source and environment files
    When a script searches NEXT_PUBLIC variables for token names
    Then none are found

  @NF-SEC-16 @T-SEC-030
  Scenario: No automatic fix step
    Given the workflow files and scripts
    When they are read
    Then no npm audit fix, no npm update and no automatic dependency pull request step is found

  @NF-SEC-16 @T-SEC-031
  Scenario: Scan result is reported
    Given the CI workflow
    When its steps are read
    Then an audit step exists for each package and its output is kept in the job log


  @NF-A11Y-05 @T-A11Y-008
  Scenario: Axe on all pages
    Given all pages
    When axe runs
    Then no violations are reported

  @NF-DOC-04 @T-DOC-006
  Scenario: Screenshots are uploaded
    Given the e2e workflow file
    When its steps are read
    Then an upload step for the screenshots exists and no commit or push step exists

  @NF-DOC-04 @T-DOC-007
  Scenario: Fraud caption says synthetic
    Given a README fixture with a fraud figure and no word synthetic in its caption
    When the proof check runs
    Then it fails

  @NF-TST-04 @T-TST-004
  Scenario: All flows pass
    Given all services running
    When the flows run
    Then every flow passes

  @NF-DOC-05 @T-DOC-008
  Scenario: Every step has a screenshot
    Given the step table in SPEC.md section 23 and the e2e configuration
    When the proof check compares them
    Then the 12 step names match in order

  @NF-DOC-05 @T-DOC-009
  Scenario: README links the proof script
    Given the README
    When the proof check runs
    Then it links SPEC.md section 23
