Feature: Booking Lock
  To prevent double booking, the system should lock a room for 10 minutes
  once a user enters the checkout screen.

  @lock
  Scenario: Successfully lock an available room
    Given room 101 is "available"
    When I lock room 101 from "2026-05-10T14:00" to "2026-05-11T12:00"
    Then the lock should be created with status "active"
    And the room status becomes "pending" on the floor plan
    And I receive a lock ID and expiration time

  @lock
  Scenario: Cannot lock an already booked room
    Given room 102 is "booked"
    When I attempt to lock room 102
    Then I should receive a 409 Conflict error

  @lock
  Scenario: Lock expires automatically after 10 minutes
    Given I have locked room 101
    And the lock has not been confirmed
    When 10 minutes have passed
    Then the lock status changes to "expired"
    And room 101 becomes "available" again
    And I receive a "lockExpired" notification
