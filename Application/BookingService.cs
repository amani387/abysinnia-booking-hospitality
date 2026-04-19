using Application.DTOs;
using Application.Interfaces;
using Domain;

namespace Application;

public class BookingService : IBookingService
{
    private readonly IBookingRepository _repo;

    public BookingService(IBookingRepository repo)
    {
        _repo = repo;
    }

    public List<AvailableRoomDTO> GetAvailableRooms(int businessId, DateTime from, DateTime to)
    {
        if (to <= from) throw new ArgumentException("Invalid date range");

        var rooms = _repo.GetRoomsByBusiness(businessId);
        var available = new List<AvailableRoomDTO>();
        foreach (var room in rooms.Where(r => r.IsActive == true))
        {
            var overlapping = _repo.GetBookingsForRoomInRange(room.Id, from, to);
            if (!overlapping.Any())
            {
                available.Add(new AvailableRoomDTO
                {
                    RoomId = room.Id,
                    RoomName = room.Name,
                    Price = room.Price
                });
            }
        }

        return available;
    }

    public Booking CreateBooking(CreateBookingDTO dto)
    {
        if (dto.To <= dto.From) throw new ArgumentException("Invalid date range");

        // Ensure room exists
        var room = _repo.GetRoomById(dto.RoomId);
        if (room == null) throw new KeyNotFoundException("Room not found");

        // Check overlap
        var overlaps = _repo.GetBookingsForRoomInRange(dto.RoomId, dto.From, dto.To);
        if (overlaps.Any()) throw new Exception("Room is not available for the selected range");

        var booking = new Booking
        {
            RoomId = dto.RoomId,
            UserId = dto.UserId,
            FromDate = dto.From,
            ToDate = dto.To
        };

        return _repo.CreateBooking(booking);
    }
}
