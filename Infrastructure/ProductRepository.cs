using Application.DTOs;
using Application.Interfaces;
using Domain;
using System.Linq;

namespace Infrastructure;

public class ProductRepository : IProductRepository
{
    private readonly DatabaseContext _context;

    public ProductRepository(DatabaseContext context)
    {
        _context = context;
    }

    public List<Product> GetAllProducts()
    {
        return _context.ProductTables
            .Select(p => new Product { Id = p.Id, Name = p.Name ?? string.Empty, Price = p.Price })
            .ToList();
    }

    public Product CreateNewProduct(Product product)
    {
        var entity = new ProductTable { Name = product.Name, Price = product.Price };
        _context.ProductTables.Add(entity);
        _context.SaveChanges();
        product.Id = entity.Id;
        return product;
    }

    public Product GetProductById(int id)
    {
        var e = _context.ProductTables.Find(id) ?? throw new KeyNotFoundException();
        return new Product { Id = e.Id, Name = e.Name ?? string.Empty, Price = e.Price };
    }

    public void RebuildDB()
    {
        _context.Database.EnsureDeleted();
        _context.Database.EnsureCreated();
    }

    public Product UpdateProduct(Product product)
    {
        var e = _context.ProductTables.Find(product.Id) ?? throw new KeyNotFoundException();
        e.Name = product.Name;
        e.Price = product.Price;
        _context.ProductTables.Update(e);
        _context.SaveChanges();
        return product;
    }

    public Product DeleteProduct(int id)
    {
        var e = _context.ProductTables.Find(id) ?? throw new KeyNotFoundException();
        _context.ProductTables.Remove(e);
        _context.SaveChanges();
        return new Product { Id = e.Id, Name = e.Name ?? string.Empty, Price = e.Price };
    }
}
