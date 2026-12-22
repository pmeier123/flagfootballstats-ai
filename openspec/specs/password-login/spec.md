# password-login Specification

## Purpose

Anmeldung per E-Mail und Passwort für einen gemeinsamen Erfassungs-Account (Rolle typist), damit sich am Spieltag ohne Mail-Umweg in Sekunden anmelden lässt. Der Mail-Link-Login bleibt für persönliche Accounts erhalten.

## Requirements


### Requirement: Password sign-in
The system SHALL allow a user to sign in with an email address and a password, in addition to the emailed login link. A successful password sign-in SHALL create a session on the current device without sending any email.

#### Scenario: Spontaneous sign-in on a new device
- **WHEN** a user enters the email address and the correct password of the shared typist account on a device that has never been signed in
- **THEN** the session is created immediately and no email is sent

#### Scenario: Wrong password
- **WHEN** a user enters a wrong password
- **THEN** the sign-in is rejected with a message and no session is created

### Requirement: Shared typist account
The system SHALL support one shared account for recording events, whose role is `typist`. Events recorded through that account are attributed to the account and are not attributed to an individual person.

#### Scenario: Shared account records events
- **WHEN** a user signed in with the shared account records an event for a game assigned to that account
- **THEN** the event is stored with the shared account as author

#### Scenario: Shared account cannot administer
- **WHEN** a user signed in with the shared account tries to change a player or a role
- **THEN** the backend rejects the request

### Requirement: Mail-link login remains available
The system SHALL keep the emailed login link as a sign-in option for personal accounts.

#### Scenario: Admin signs in by link
- **WHEN** an admin requests a login link
- **THEN** an email with a one-time link is sent and following it creates a session
