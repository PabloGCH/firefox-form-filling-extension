# region-selection Specification

## Purpose

Lets users choose a target HTML element on the active page for filling while keeping selection mode exclusive and recoverable.

## Requirements

### Requirement: Start exclusive region-selection mode

The popup SHALL provide a Select Region button for the active tab. Activating it SHALL place the tab in selection mode and show an in-page picker overlay with instructions and a Cancel control. While selection mode is active, the extension MUST disable applicable popup controls and MUST reject new Select Region or Fill requests for that tab.

#### Scenario: Enter selection mode

- **WHEN** the user activates Select Region in the popup
- **THEN** the extension enters selection mode for the active tab and displays an in-page selection overlay that does not modify the page layout

#### Scenario: Controls are disabled during selection

- **WHEN** the popup is open or reopened while the tab is in selection mode
- **THEN** its selection and fill controls are disabled, and any duplicate Select Region or Fill request is rejected until selection ends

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

### Requirement: Scope selected regions to tabs and pages

A selected region SHALL belong to its tab and remain available across popup closes and reopens while the page remains loaded. Reloading or navigating the tab, closing the tab, or removing the selected element from the document SHALL invalidate the selection; a fill against an invalid target SHALL fail without modifying the page and ask the user to select a region again.

#### Scenario: Select different regions in different tabs

- **WHEN** the user selects a region in one tab and then selects a different region in another tab
- **THEN** each tab retains its own selected region independently

#### Scenario: Navigation clears the selection

- **WHEN** the selected tab reloads or navigates to another page
- **THEN** the previous selected region is discarded and Fill is unavailable until a region is selected on the new page

#### Scenario: Selected element is removed

- **WHEN** the user starts a fill after the selected element has been removed from the document
- **THEN** the fill fails with a message asking the user to select a region again and no fields are modified

### Requirement: Report pages where selection is unavailable

On pages where the extension cannot inject its picker, such as browser internal pages or restricted extension sites, the extension MUST NOT enter selection mode and SHALL show an error explaining that the current page cannot be selected.

#### Scenario: Open selection on a restricted page

- **WHEN** the user activates Select Region while the active tab shows a restricted browser page
- **THEN** the extension remains idle, shows an unavailable-page error, and does not inject scripts into the page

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
