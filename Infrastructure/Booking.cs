using System;
using System.Collections.Generic;

namespace Infrastructure
{
    public partial class Booking
    {
        public int Id { get; set; }
        public int RoomId { get; set; }
        public int? UserId { get; set; }
        public DateTime FromDate { get; set; }
        public DateTime ToDate { get; set; }
        public DateTime CreatedAt { get; set; }

        public virtual Room Room { get; set; } = null!;
        public virtual User? User { get; set; }
    }
}
