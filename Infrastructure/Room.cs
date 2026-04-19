using System;
using System.Collections.Generic;

namespace Infrastructure
{
    public partial class Room
    {
        public Room()
        {
            Bookings = new HashSet<Booking>();
        }

        public int Id { get; set; }
        public int BusinessId { get; set; }
        public string? Name { get; set; }
        public decimal Price { get; set; }
        public bool? IsActive { get; set; }
        public DateTime CreatedAt { get; set; }

        public virtual Business Business { get; set; } = null!;
        public virtual ICollection<Booking> Bookings { get; set; }
    }
}
