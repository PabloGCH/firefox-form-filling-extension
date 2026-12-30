# Spec Delta

## MODIFIED Requirements

### Requirement: Highlight and choose a target element

In selection mode, moving the pointer over the page SHALL highlight the element under the pointer without altering page content or values. Clicking an element SHALL select that element as the fill region, exit selection mode, remove the picker overlay, show the in-page action bar for the selection, and refrain from triggering the element's default action or propagating the selection click to the page.

#### Scenario: Choose an element

- **WHEN** the user clicks a form container while selection mode is active
- **THEN** the extension records that element as the tab's selected region, removes the picker overlay, shows the in-page action bar, and allows filling to proceed

#### Scenario: Selection does not activate the page control

- **WHEN** the user clicks a button, link, or input while selecting a region
- **THEN** the extension selects the element without submitting a form, following the link, or changing the control's value

### Requirement: Cancel selection without changing the target

The picker SHALL provide a Cancel control and SHALL respond to the Escape key by exiting selection mode. Cancelling MUST remove the picker overlay, preserve any previously selected region for that tab, restore that selection's in-page action bar when one exists, and allow popup actions again.

#### Scenario: Cancel with Escape

- **WHEN** selection mode is active and the user presses Escape
- **THEN** the overlay is removed, selection mode ends, any previously selected region remains selected, and its in-page action bar is shown again

#### Scenario: Cancel with the in-page control

- **WHEN** selection mode is active and the user activates the picker's Cancel control
- **THEN** selection mode ends without changing the selected region and any prior selection's action bar is restored

## ADDED Requirements

### Requirement: Offer in-page actions after region selection

After a region is selected, the extension SHALL show an in-page action bar offering **Fill**, **Change region**, and **Dismiss** controls without modifying page layout or content. The bar SHALL be hidden while the picker is active, SHALL show Fill disabled with missing-prerequisite guidance when fill cannot run, and SHALL disappear when the selection becomes invalid.

#### Scenario: Action bar appears after selection

- **WHEN** the user clicks an element in selection mode
- **THEN** the picker overlay is removed and an in-page action bar appears with Fill, Change region, and Dismiss controls

#### Scenario: Action bar explains missing prerequisites

- **WHEN** no source file or model profile is active after the user selects a region
- **THEN** the action bar shows Fill disabled and identifies the missing source or model prerequisite

#### Scenario: Change region from the action bar

- **WHEN** the user activates Change region in the action bar
- **THEN** the action bar hides, selection mode starts again, and cancelling that selection restores the bar for the previous region

#### Scenario: Dismiss the action bar

- **WHEN** the user activates Dismiss in the action bar
- **THEN** the bar hides while the selected region remains available to the popup and to later Fill actions

#### Scenario: Selection becomes invalid

- **WHEN** the page navigates or reloads, the tab closes, or the selected element is removed from the document
- **THEN** the action bar is removed and Fill is unavailable until a region is selected again
