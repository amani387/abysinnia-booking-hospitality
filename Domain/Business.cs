namespace Domain;

public class Business
{
    public int Id { get; set; }
    // Name of the business (hotel, guest house)
    public string Name { get; set; }
    // Location string (city, address)
    public string Location { get; set; }
    // Business type e.g. "Hotel", "GuestHouse", "Restaurant"
    public string Type { get; set; }
    // Is the business active / approved by admin
    public bool IsApproved { get; set; }

    public int? OwnerUserId { get; set; }
    public DateTime CreatedAt { get; set; }

    // Navigation
    public List<Room> Rooms { get; set; } = new();
    public List<Meal> Meals { get; set; } = new();
    public List<RestaurantTable> RestaurantTables { get; set; } = new();
}
