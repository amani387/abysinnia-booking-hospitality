using Domain;

namespace Application.Interfaces;

public interface IBookingRepository
{
    // Get bookings for a room overlapping the provided range
    public List<Booking> GetBookingsForRoomInRange(int roomId, DateTime from, DateTime to);
    public Booking CreateBooking(Booking booking);
    public List<Room> GetRoomsByBusiness(int businessId);
    public Room GetRoomById(int id);
}
