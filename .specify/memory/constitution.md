<!--
Sync Impact Report:
- Version: N/A → 1.0.0 (Initial constitution ratified)
- Ratification Date: 2025-11-08
- Last Amended: 2025-11-08
- Principles Established:
  1. Simplicity First (YAGNI) - No speculative features
  2. Test-Driven Development (NON-NEGOTIABLE) - Red-Green-Refactor mandatory
  3. API Contract Clarity - Explicit schemas for all interfaces
  4. Incremental Delivery - Independent, prioritized user stories
  5. Documentation as Code - Docs treated as first-class citizens
- Added Sections:
  * Development Workflow (code review, quality gates, feature process)
  * Governance (amendment process, compliance requirements)
- Templates Status:
  ✅ plan-template.md - Created and updated with Constitution Check section
  ✅ spec-template.md - Created and updated with Constitution Compliance note
  ✅ tasks-template.md - Created and updated with TDD requirements (tests now REQUIRED)
  ✅ Command files copied from SpecTree
- Propagation Changes:
  * plan-template.md: Added explicit checklist for all 5 constitution principles
  * spec-template.md: Added constitution compliance note to header
  * tasks-template.md: Changed tests from OPTIONAL to REQUIRED, added TDD reminder
- Follow-up TODOs: None - all templates synchronized
-->

# MagicWordsAPI Constitution

## Core Principles

### I. Simplicity First (YAGNI)

Every feature, class, and abstraction MUST justify its existence with a concrete, present-day need.
The project follows "You Aren't Gonna Need It" principles strictly:

- Build the simplest solution that solves the current problem
- No speculative features or "future-proofing" without documented requirements
- Complexity MUST be justified in writing before implementation
- Abstractions are added only when duplication proves painful (Rule of Three)
- Default to direct, straightforward implementations over clever patterns

**Rationale**: Premature complexity is technical debt. Simple code is easier to understand, test,
modify, and debug. Complexity should emerge from real needs, not imagined futures.

### II. Test-Driven Development (NON-NEGOTIABLE)

All production code MUST follow strict TDD discipline:

1. Write the test first
2. Verify the test fails (Red)
3. Write minimal code to pass (Green)
4. Refactor while keeping tests green
5. No production code without failing tests first

**Requirements**:
- Unit tests for all business logic
- Integration tests for API endpoints
- Contract tests for external interfaces
- Tests MUST be reviewed and approved before implementation begins
- Test coverage metrics tracked (minimum 80% for new code)

**Rationale**: TDD ensures correctness, forces good design, provides living documentation,
and creates a safety net for refactoring. Tests are the specification.

### III. API Contract Clarity

Every API endpoint, library interface, and integration point MUST have explicit contracts:

- Request/response schemas clearly defined (using JSON Schema, OpenAPI, or similar)
- Error responses documented with examples
- Authentication and authorization requirements stated
- Rate limits and performance expectations specified
- Breaking changes MUST increment major version (semantic versioning)

**Contract Testing**:
- All contracts MUST have automated tests
- Consumer-driven contract tests for external integrations
- Schema validation on all API boundaries

**Rationale**: Clear contracts prevent integration failures, enable parallel development,
and create reliable interfaces that teams can depend on.

### IV. Incremental Delivery

Features MUST be broken down into independently deliverable user stories:

- Each story provides standalone value
- Stories are prioritized (P1, P2, P3...)
- P1 stories define the Minimum Viable Product (MVP)
- Each story can be tested, deployed, and demonstrated independently
- No "all-or-nothing" releases

**Implementation Order**:
1. Setup infrastructure (Phase 1)
2. Foundation/prerequisites (Phase 2) - BLOCKS all stories
3. User Story 1 (P1) - MVP
4. User Story 2 (P2) - enhancement
5. User Story N (P3+) - additional value

**Rationale**: Incremental delivery enables fast feedback, reduces risk, allows for course
correction, and ensures continuous value delivery to users.

### V. Documentation as Code

Documentation MUST live alongside code and be treated with equal importance:

- API documentation generated from code (OpenAPI/Swagger)
- README files MUST include quick start guide
- Each major component has a docs/ file explaining purpose and usage
- Code comments explain "why", not "what"
- Architecture decisions recorded in ADR format (Architecture Decision Records)

**Mandatory Documentation**:
- `/README.md` - Project overview and getting started
- `/docs/api.md` - API reference (or generated OpenAPI)
- `/docs/quickstart.md` - Step-by-step setup and first use
- `/specs/{feature}/` - Feature specs, plans, and design docs

**Rationale**: Documentation enables onboarding, reduces knowledge silos, and serves as
a contract between what's promised and what's delivered. Outdated docs are worse than no docs.

## Development Workflow

### Code Review Requirements

All code changes MUST go through review:

- Pull requests MUST reference related spec/task documents
- Tests MUST pass before review
- At least one approver required for merge
- Constitution compliance checked during review

### Quality Gates

Before merge, code MUST meet:

- All tests passing (unit, integration, contract)
- Test coverage ≥80% for new code
- Linting and formatting checks pass
- Documentation updated for user-facing changes
- No security vulnerabilities in dependencies

### Feature Development Process

1. **Specify** (`/specify`) - Create feature spec with user stories
2. **Plan** (`/plan`) - Generate implementation plan and design docs
3. **Tasks** (`/tasks`) - Break down into executable tasks
4. **Implement** (`/implement`) - Execute TDD workflow, story by story
5. **Review** - Constitution compliance + code quality
6. **Deploy** - Incremental, per-story deployment when possible

## Governance

This constitution supersedes all other development practices and guidelines.

**Amendment Process**:
- Proposed amendments MUST be documented in a pull request
- Amendments MUST include rationale and migration plan
- Version bumped according to semantic versioning:
  - MAJOR: Backward incompatible principle changes
  - MINOR: New principles or major clarifications
  - PATCH: Wording improvements, typo fixes
- All dependent templates and docs MUST be updated simultaneously

**Compliance**:
- All pull requests MUST verify constitution compliance
- Complexity MUST be justified in writing (logged in plan.md)
- Team members can challenge non-compliance and require justification
- Regular reviews (quarterly) to ensure principles still serve project needs

**Runtime Guidance**:
- Development guidance provided in `/docs/development.md`
- Architecture patterns documented in `/docs/architecture/`
- For AI agents: follow SpecKit workflow commands in `.claude/commands/`

**Version**: 1.0.0 | **Ratified**: 2025-11-08 | **Last Amended**: 2025-11-08
