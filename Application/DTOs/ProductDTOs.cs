
namespace Application.DTOs;

public class PostProductDTO
{
    public decimal Price { get; set; }
    public string Name { get; set; }
}

public class PartialUpdateProductDTO
{
    public decimal? Price { get; set; }
    public string? Name { get; set; }
    public int Id { get; set; }
}