# game-day-roster Specification

## Purpose

Per game day: which players are present and their role priorities (QB, offense, defense, blitz), so that capture selection lists show only the game's roster in priority order. Priorities are not part of player master data.

## Requirements

### Requirement: Game day roster and roles
The system SHALL maintain for each game the roster of players present and, for each present player, four priorities (offense, defense, qb, blitz), each an integer from 1 to 9, where 1 is the highest priority and 9 means "not intended". Players not on the roster are not offered in capture selection lists of that game.

#### Scenario: Set roster and roles for a game day
- **WHEN** a user marks players as present and sets their priorities on the game day setup page and saves
- **THEN** the roster and priorities are stored for that game and shown the next time the page is opened

#### Scenario: Priority outside 1 to 9
- **WHEN** a user saves a priority of 0 or 10
- **THEN** the system rejects the input and names the invalid field

### Requirement: No constraints on role counts
The system SHALL NOT restrict how many players receive the same priority value within a unit, including priority 1 and priority 2.

#### Scenario: Several starters
- **WHEN** five players have offense priority 1 for one game
- **THEN** the system saves them without warning or rejection

### Requirement: Soft limit of 15 present players
The system SHALL show a warning when more than 15 players are present for a game, and SHALL still allow saving. The limit is a guideline, not a hard constraint.

#### Scenario: Sixteenth player
- **WHEN** a user marks a 16th player as present
- **THEN** the page shows a warning that the guideline of 15 is exceeded and the save action remains available

### Requirement: Copy roster from a recent game day
The system SHALL allow a user to copy presence and priorities from one of the three most recent game days into the game day being set up. The copy replaces the current selection on the page before saving and is not stored until the user saves.

#### Scenario: Copy from last game day
- **WHEN** a user chooses the most recent earlier game day as template
- **THEN** presence and all four priorities of every player are replaced with the template values, and nothing is stored until the user saves

#### Scenario: No earlier game day
- **WHEN** no earlier game day exists
- **THEN** the copy option is not offered

### Requirement: Player master data without priorities
The system SHALL store for each player a stable id, a jersey number, a name and an active flag. Priorities are not part of player master data.

#### Scenario: Create player
- **WHEN** an admin creates a player with number "97" and name "Yunus Ulrich"
- **THEN** the player is stored without priorities and can be added to any game day roster

### Requirement: Priority-based ordering in capture
The system SHALL sort offense lineup, defense lineup, QB and blitzer selection lists ascending by the priority of the respective game day, ties broken by jersey number. For a game without a saved roster setup, every priority SHALL be treated as 9.

#### Scenario: QB list order
- **WHEN** the QB list is shown for a game with QB priorities 9, 1, 2, 9, 9 among the roster players
- **THEN** the player with priority 1 is first, then priority 2, then the rest by jersey number

#### Scenario: Game without setup
- **WHEN** a game has no roster setup
- **THEN** all selection lists are sorted by jersey number and the capture page shows the existing hint to set the roster

### Requirement: Game day CSV import and export
The system SHALL export the roster of a game day as CSV with columns number, name, present, offense_order, defense_order, qb_order, blitz_order. The system SHALL import such a CSV for a chosen game day, updating the roster and priorities of that game day, and SHALL NOT change player master data through this import.

#### Scenario: Export game day roster
- **WHEN** a user exports the roster of a game day
- **THEN** a CSV with one row per player of the master data is produced, with present and priorities for that game day

#### Scenario: Import invalid row
- **WHEN** an imported row has an unknown jersey number or a priority outside 1 to 9
- **THEN** the row is reported with row number and reason, and nothing is saved until the user confirms
