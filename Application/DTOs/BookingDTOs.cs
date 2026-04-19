using System.ComponentModel.DataAnnotations;

namespace Application.DTOs;

public class CreateBookingDTO
{
    [Required]
    public int RoomId { get; set; }
    [Required]
    public int UserId { get; set; }
    [Required]
    public DateTime From { get; set; }
    [Required]
    public DateTime To { get; set; }
}

public class AvailableRoomDTO
{
    public int RoomId { get; set; }
    public string RoomName { get; set; }
    public decimal Price { get; set; }
}
