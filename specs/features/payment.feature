Feature: Payment Flow
  To finalize a booking, I must pay using a supported method.
  Real gateway integration is deferred; mock flow is used until government onboarding completes.

  @payment @mock
  Scenario: Initiate Telebirr payment
    Given I have an active lock for room 101
    When I initiate payment with method "telebirr" and amount 1200 ETB
    Then the system returns a payment ID and instructions
    And the payment mode is "mock"

  @payment @mock
  Scenario: Payment success confirms booking
    Given I have initiated payment for paymentId "pay123"
    When the mock confirm endpoint reports "success"
    Then the booking is created with status "confirmed"
    And the room becomes "booked" on the floor plan

  @payment @mock
  Scenario: Payment failure does not create booking
    Given I have initiated payment for paymentId "pay123"
    When the mock confirm endpoint reports "failed"
    Then no booking is created
    And the room remains "available"
