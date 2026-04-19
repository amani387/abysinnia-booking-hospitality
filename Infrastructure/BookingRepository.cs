using Application.Interfaces;
using D = Domain;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure;

public class BookingRepository : IBookingRepository
{
    private readonly DatabaseContext _context;

    public BookingRepository(DatabaseContext context)
    {
        _context = context;
    }
    public List<D.Booking> GetBookingsForRoomInRange(int roomId, DateTime from, DateTime to)
    {
        // overlapping condition: booking.From < to && booking.To > from
        return _context.Bookings
            .Where(b => b.RoomId == roomId && b.FromDate < to && b.ToDate > from)
            .AsNoTracking()
            .Select(b => new D.Booking
            {
                Id = b.Id,
                RoomId = b.RoomId,
                UserId = b.UserId,
                FromDate = b.FromDate,
                ToDate = b.ToDate,
                CreatedAt = b.CreatedAt
            })
            .ToList();
    }

    public D.Booking CreateBooking(D.Booking booking)
    {
        var entity = new Infrastructure.Booking
        {
            RoomId = booking.RoomId,
            UserId = booking.UserId,
            FromDate = booking.FromDate,
            ToDate = booking.ToDate
        };
        _context.Bookings.Add(entity);
        _context.SaveChanges();
        booking.Id = entity.Id;
        booking.CreatedAt = entity.CreatedAt;
        return booking;
    }

    public List<D.Room> GetRoomsByBusiness(int businessId)
    {
        return _context.Rooms
            .Where(r => r.BusinessId == businessId)
            .AsNoTracking()
            .Select(r => new D.Room
            {
                Id = r.Id,
                BusinessId = r.BusinessId,
                Name = r.Name ?? string.Empty,
                Price = r.Price,
                IsActive = r.IsActive ?? true,
                CreatedAt = r.CreatedAt
            })
            .ToList();
    }

    public D.Room GetRoomById(int id)
    {
        var r = _context.Rooms.Find(id) ?? throw new KeyNotFoundException();
        return new D.Room
        {
            Id = r.Id,
            BusinessId = r.BusinessId,
            Name = r.Name ?? string.Empty,
            Price = r.Price,
            IsActive = r.IsActive ?? true,
            CreatedAt = r.CreatedAt
        };
    }
}
