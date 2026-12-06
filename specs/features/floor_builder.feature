Feature: Floor builder for new properties

  A merchant sets up a bookable floor without drawing an SVG. Every table and every bed is a
  bookable spot of its own. Beds that share an area belong to the same hotel room.

  Scenario: A new restaurant starts from a template
    Given an approved merchant creates a property of type restaurant
    When the merchant opens the floor builder
    Then the builder offers the Café, Restaurant, and Empty floor templates
    When the merchant picks Café with a typical price of 1000 ETB
    Then the floor shows 6 tables, each with a name, seats, and a price

  Scenario: A new hotel starts from a template
    Given an approved merchant creates a property of type hotel
    When the merchant picks the Hotel floor template
    Then the floor shows 6 rooms
    And each bed is its own bookable spot named after its room

  Scenario: The merchant arranges the floor
    Given a floor in the builder
    When the merchant drags a table
    Then the table moves on a 10 cm grid and stays inside the floor
    When the merchant adds a bed to Room 101, which holds one bed
    Then the first bed is renamed "Room 101 · Bed 1" and the new bed is "Room 101 · Bed 2"
    When the merchant unticks Bookable on a bed
    Then guests see that bed as offline

  Scenario: Saving keeps bookings attached
    Given a saved floor whose table T1 has an upcoming confirmed booking
    When the merchant renames T1 and moves it, then saves
    Then T1 keeps its room id and its booking
    When the merchant removes T1 and saves
    Then the save is refused with 409 and names T1
    And nothing on the floor changes

  Scenario: An older flat floor converts to 3D
    Given a stay property whose floor plan scene is svg with 2 rooms
    When the merchant opens the floor builder and chooses Convert to 3D floor
    Then each room becomes a double bed with the room's name, price, and zoneId
    And saving stores scene isometric

  Scenario: A guest books a bed
    Given an isometric floor with beds grouped by room
    When a guest opens the property
    Then the side list groups beds under their room names
    And the card says "Select a free bed"
    When the guest selects an available bed
    Then reserving it creates a lock for that bed's room id
