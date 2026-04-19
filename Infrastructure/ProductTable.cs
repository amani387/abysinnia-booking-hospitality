using System;
using System.Collections.Generic;

namespace Infrastructure
{
    public partial class ProductTable
    {
        public int Id { get; set; }
        public string Name { get; set; } = null!;
        public decimal Price { get; set; }
    }
}
