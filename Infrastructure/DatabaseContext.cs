using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

namespace Infrastructure
{
    public partial class DatabaseContext : DbContext
    {
        public DatabaseContext()
        {
        }

        public DatabaseContext(DbContextOptions<DatabaseContext> options)
            : base(options)
        {
        }

        public virtual DbSet<Booking> Bookings { get; set; } = null!;
        public virtual DbSet<Business> Businesses { get; set; } = null!;
        public virtual DbSet<Meal> Meals { get; set; } = null!;
        public virtual DbSet<ProductTable> ProductTables { get; set; } = null!;
        public virtual DbSet<RestaurantTable> RestaurantTables { get; set; } = null!;
        public virtual DbSet<Room> Rooms { get; set; } = null!;
        public virtual DbSet<User> Users { get; set; } = null!;

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<Booking>(entity =>
            {
                entity.HasIndex(e => new { e.RoomId, e.FromDate, e.ToDate }, "IX_Bookings_Room_Range");

                entity.Property(e => e.CreatedAt).HasDefaultValueSql("(sysutcdatetime())");

                entity.HasOne(d => d.Room)
                    .WithMany(p => p.Bookings)
                    .HasForeignKey(d => d.RoomId)
                    .HasConstraintName("FK_Bookings_Room");

                entity.HasOne(d => d.User)
                    .WithMany(p => p.Bookings)
                    .HasForeignKey(d => d.UserId)
                    .OnDelete(DeleteBehavior.SetNull)
                    .HasConstraintName("FK_Bookings_User");
            });

            modelBuilder.Entity<Business>(entity =>
            {
                entity.HasIndex(e => e.Location, "IX_Businesses_Location");

                entity.Property(e => e.CreatedAt).HasDefaultValueSql("(sysutcdatetime())");

                entity.Property(e => e.Location).HasMaxLength(256);

                entity.Property(e => e.Name).HasMaxLength(256);

                entity.Property(e => e.Type).HasMaxLength(50);

                entity.HasOne(d => d.OwnerUser)
                    .WithMany(p => p.Businesses)
                    .HasForeignKey(d => d.OwnerUserId)
                    .OnDelete(DeleteBehavior.SetNull)
                    .HasConstraintName("FK_Businesses_OwnerUser");
            });

            modelBuilder.Entity<Meal>(entity =>
            {
                entity.HasIndex(e => e.BusinessId, "IX_Meals_BusinessId");

                entity.Property(e => e.CreatedAt).HasDefaultValueSql("(sysutcdatetime())");

                entity.Property(e => e.Name).HasMaxLength(256);

                entity.Property(e => e.Price).HasColumnType("decimal(10, 2)");

                entity.HasOne(d => d.Business)
                    .WithMany(p => p.Meals)
                    .HasForeignKey(d => d.BusinessId)
                    .HasConstraintName("FK_Meals_Business");
            });

            modelBuilder.Entity<ProductTable>(entity =>
            {
                entity.ToTable("ProductTable");

                entity.Property(e => e.Name).HasMaxLength(256);

                entity.Property(e => e.Price).HasColumnType("decimal(10, 2)");
            });

            modelBuilder.Entity<RestaurantTable>(entity =>
            {
                entity.HasIndex(e => e.BusinessId, "IX_RestTables_BusinessId");

                entity.Property(e => e.CreatedAt).HasDefaultValueSql("(sysutcdatetime())");

                entity.Property(e => e.IsActive)
                    .IsRequired()
                    .HasDefaultValueSql("((1))");

                entity.Property(e => e.Name).HasMaxLength(256);

                entity.Property(e => e.Seats).HasDefaultValueSql("((1))");

                entity.HasOne(d => d.Business)
                    .WithMany(p => p.RestaurantTables)
                    .HasForeignKey(d => d.BusinessId)
                    .HasConstraintName("FK_RestTables_Business");
            });

            modelBuilder.Entity<Room>(entity =>
            {
                entity.HasIndex(e => e.BusinessId, "IX_Rooms_BusinessId");

                entity.Property(e => e.CreatedAt).HasDefaultValueSql("(sysutcdatetime())");

                entity.Property(e => e.IsActive)
                    .IsRequired()
                    .HasDefaultValueSql("((1))");

                entity.Property(e => e.Name).HasMaxLength(256);

                entity.Property(e => e.Price).HasColumnType("decimal(10, 2)");

                entity.HasOne(d => d.Business)
                    .WithMany(p => p.Rooms)
                    .HasForeignKey(d => d.BusinessId)
                    .HasConstraintName("FK_Rooms_Business");
            });

            modelBuilder.Entity<User>(entity =>
            {
                entity.HasIndex(e => e.Email, "UQ__Users__A9D1053469F5DA9D")
                    .IsUnique();

                entity.Property(e => e.CreatedAt).HasDefaultValueSql("(sysutcdatetime())");

                entity.Property(e => e.Email).HasMaxLength(256);

                entity.Property(e => e.Hash).HasMaxLength(512);

                entity.Property(e => e.Role)
                    .HasMaxLength(50)
                    .HasDefaultValueSql("('Customer')");

                entity.Property(e => e.Salt).HasMaxLength(128);
            });

            OnModelCreatingPartial(modelBuilder);
        }

        partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
    }
}
