Feature: Search & Discovery
  As a guest, I want to find properties by location, date, and category
  so that I can book my preferred room or table.

  @search
  Scenario: Search by subcity and date range
    Given the following properties exist:
      | name       | subcity | category | price |
      | Bole Hotel | Bole    | stay     | 1200  |
    When I search with subcity "Bole" and check-in "2026-05-10"
    Then I should see properties in Bole available for that date
    And the results should include "Bole Hotel"

  @search @floorplan
  Scenario: View interactive floor plan
    Given a property "Bole Hotel" has a floor plan with rooms:
      | roomId | name     | status    |
      | 101    | Deluxe   | available |
      | 102    | Standard | booked    |
    When I fetch property detail for "Bole Hotel"
    Then the response should contain the SVG floor plan
    And room 101 status should be "available"
    And room 102 status should be "booked"
