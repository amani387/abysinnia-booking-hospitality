Feature: Cancellation & Refund
  As a guest, I want to cancel a booking and receive a fair refund.

  @cancellation
  Scenario: Cancel with flexible policy more than 24h before check-in
    Given I have a confirmed booking for "2026-05-20"
    And the property's cancellation policy is "flexible"
    And the current time is before "2026-05-19T00:00"
    When I cancel my booking
    Then the booking is cancelled
    And I receive a full refund minus 10 Birr processing fee
    And the room becomes "available" again

  @cancellation
  Scenario: Cancel within 24h (moderate policy)
    Given I have a booking for "2026-05-20" with "moderate" policy
    And the current time is within 24h of check-in
    When I cancel
    Then I receive 50% refund
    And the merchant is notified
