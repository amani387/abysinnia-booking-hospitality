Feature: Merchant onboarding and platform review
  A business owner applies, an administrator verifies them, the owner builds a listing,
  and an administrator puts it live. Every rejection carries a reason the owner sees.

  Background:
    Given an administrator account exists

  Scenario: A merchant applies with documents and a payout account
    Given I registered as a merchant and I am signed in
    When I fill in my business details
    And I upload my trade licence, TIN certificate and owner ID
    And I enter the bank account for payouts
    And I confirm and submit the application
    Then I see my application status page with a reference number
    And the application appears in the administrator's "To review" queue

  Scenario: An application without all documents cannot be submitted
    Given I am filling in the merchant application
    When I have not uploaded the TIN certificate
    Then I cannot continue past the documents step

  Scenario: The administrator approves a merchant
    Given a pending application with all three documents
    When the administrator opens it, checks the documents and approves it
    Then the merchant's status page moves on to the dashboard within 20 seconds
    And the merchant can create properties
    And the approval is recorded in the application's history with the administrator's name

  Scenario: The administrator rejects an application with a reason
    Given a pending application
    When the administrator rejects it with the reason "Trade licence is expired"
    Then the merchant is taken back to the application with their previous answers filled in
    And they see "Trade licence is expired"
    And after fixing it they can resubmit, which adds "Application resubmitted" to the history

  Scenario: A rejection needs a reason
    When the administrator tries to reject an application without a reason
    Then the rejection is refused

  Scenario: An application cannot be decided twice
    Given an application another administrator already approved
    When I try to reject it
    Then I am told it was already approved

  Scenario: Listing review sends a property back with changes
    Given an approved merchant submitted a property with its floor plan
    When the administrator previews the floor and bookable spots
    And requests changes with "Room 3 has no price"
    Then the property shows "Changes requested" with that note on the merchant's dashboard
    And the merchant can edit it and submit it again

  Scenario: Listing review publishes a property
    Given a property waiting for review with at least one bookable spot
    When the administrator approves and publishes it
    Then guests can find and book it

  Scenario: A non-administrator opens the admin console
    Given I am signed in as a merchant in this browser
    When I open the admin console
    Then I am told this account is not an administrator and offered to sign in as one
