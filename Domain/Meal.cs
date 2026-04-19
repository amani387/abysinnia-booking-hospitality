namespace Domain;

public class Meal
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string Name { get; set; }
    public decimal Price { get; set; }
    public DateTime CreatedAt { get; set; }

    // Navigation
    public Business? Business { get; set; }
}
