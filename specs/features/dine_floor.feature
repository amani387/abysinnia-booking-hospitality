Feature: Isometric dine floor

  A restaurant floor is a set of tables with positions. A hotel floor stays an SVG.
  Selecting a free table still creates the existing reservation lock. There is no order cart.

  Scenario: Guest reserves a table on an isometric floor
    Given a dine property whose floor plan scene is isometric
    And every room has a layout with x, z, shape, and seats
    When a guest opens the property
    Then each table is drawn from its layout
    And available tables use blue chairs
    And booked tables use red chairs
    And pending tables use amber chairs
    When the guest selects an available table
    Then the card shows the table name, seat count, and price
    And reserving that table creates a lock for the same room

  Scenario: Older stay properties keep the SVG map until converted
    Given a stay property whose floor plan scene is svg
    When a guest opens the property
    Then the floor is the SVG zone map
    And rooms without a layout are not placed in 3D
    # New stay properties use isometric floors with beds: see floor_builder.feature.

  Scenario: An isometric save must include every table layout
    Given a merchant saves a floor plan with scene isometric
    When any room is missing layout x, z, shape, or seats
    Then the API rejects the save
    And an omitted scene keeps the scene already stored
