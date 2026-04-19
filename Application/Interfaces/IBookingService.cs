using Application.DTOs;
using Domain;

namespace Application.Interfaces;

public interface IBookingService
{
    public List<AvailableRoomDTO> GetAvailableRooms(int businessId, DateTime from, DateTime to);
    public Booking CreateBooking(CreateBookingDTO dto);
}
