using System;
using System.Collections.Generic;

namespace Infrastructure
{
    public partial class User
    {
        public User()
        {
            Bookings = new HashSet<Booking>();
            Businesses = new HashSet<Business>();
        }

        public int Id { get; set; }
        public string Email { get; set; } = null!;
        public string Hash { get; set; } = null!;
        public string Salt { get; set; } = null!;
        public string Role { get; set; } = null!;
        public DateTime CreatedAt { get; set; }

        public virtual ICollection<Booking> Bookings { get; set; }
        public virtual ICollection<Business> Businesses { get; set; }
    }
}
