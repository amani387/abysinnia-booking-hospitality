using System;
using System.Collections.Generic;

namespace Infrastructure
{
    public partial class Meal
    {
        public int Id { get; set; }
        public int BusinessId { get; set; }
        public string Name { get; set; } = null!;
        public decimal Price { get; set; }
        public int Stock { get; set; }
        public DateTime CreatedAt { get; set; }

        public virtual Business Business { get; set; } = null!;
    }
}
