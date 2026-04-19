using System;
using System.Collections.Generic;

namespace Infrastructure
{
    public partial class Business
    {
        public Business()
        {
            Meals = new HashSet<Meal>();
            RestaurantTables = new HashSet<RestaurantTable>();
            Rooms = new HashSet<Room>();
        }

        public int Id { get; set; }
        public string Name { get; set; } = null!;
        public string? Location { get; set; }
        public string Type { get; set; } = null!;
        public bool IsApproved { get; set; }
        public int? OwnerUserId { get; set; }
        public DateTime CreatedAt { get; set; }

        public virtual User? OwnerUser { get; set; }
        public virtual ICollection<Meal> Meals { get; set; }
        public virtual ICollection<RestaurantTable> RestaurantTables { get; set; }
        public virtual ICollection<Room> Rooms { get; set; }
    }
}
