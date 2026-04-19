namespace Domain;

public class RestaurantTable
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string? Name { get; set; }
    public int Seats { get; set; }
    public bool? IsActive { get; set; }
    public DateTime CreatedAt { get; set; }

    public Business? Business { get; set; }
}
