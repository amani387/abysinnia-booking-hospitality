namespace Domain;

public class Booking
{
    public int Id { get; set; }
    public int RoomId { get; set; }
    public int? UserId { get; set; }
    public DateTime FromDate { get; set; }
    public DateTime ToDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Navigation
    public Room? Room { get; set; }

}
