namespace Domain;

public class Room
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string? Name { get; set; }
    public decimal Price { get; set; }
    public bool? IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }

    // Navigation
    public Business? Business { get; set; }
    public List<Booking> Bookings { get; set; } = new();
}
