
import { useCallback, useEffect, useState } from "react";
import { Heart } from "lucide-react";

import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";

import ProductCard from "../components/ProductCard";

import "./Favorites.css";

export default function Favorites() {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState("products");
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // =====================================
  // LOAD SAVED PRODUCTS
  // =====================================

  const loadFavorites = useCallback(async () => {
    if (!user?.id) {
      setFavorites([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      // First: get this user's saved favorite records.
      const { data: favoriteRows, error: favoriteError } =
        await supabase
          .from("favorites")
          .select("id, product_id, created_at")
          .eq("user_id", user.id)
          .not("product_id", "is", null)
          .order("created_at", { ascending: false });

      if (favoriteError) throw favoriteError;

      const rows = favoriteRows || [];

      if (rows.length === 0) {
        setFavorites([]);
        return;
      }

      const productIds = [
        ...new Set(rows.map((item) => item.product_id).filter(Boolean)),
      ];

      if (productIds.length === 0) {
        setFavorites([]);
        return;
      }

      // Second: fetch the actual products.
      const { data: products, error: productsError } =
        await supabase
          .from("products_feed")
          .select("*")
          .in("id", productIds);

      if (productsError) throw productsError;

      // Preserve the order of the saved favorites.
      const productMap = new Map(
        (products || []).map((product) => [
          product.id,
          product,
        ])
      );

      const savedProducts = rows
        .map((favorite) => {
          const product = productMap.get(favorite.product_id);

          if (!product) return null;

          return {
            ...product,
            favorite_id: favorite.id,
          };
        })
        .filter(Boolean);

      setFavorites(savedProducts);
    } catch (err) {
      console.error("Loading favorites error:", err);

      setError(
        err.message || "Unable to load your favorite products."
      );
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  // =====================================
  // LOAD WHEN PAGE OPENS
  // =====================================

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  // =====================================
  // HANDLE FAVORITE REMOVAL
  // =====================================

  function handleFavoriteChange(productId, isFavorite) {
    if (!isFavorite) {
      setFavorites((current) =>
        current.filter((product) => product.id !== productId)
      );
    }
  }

  // =====================================
  // PAGE UI
  // =====================================

  return (
    <div className="favorites-page">

      {/* HEADER */}

      <div className="favorites-header">
        <div>
          <h2>My Favorites</h2>

          <p>
            Your saved items in one place.
          </p>
        </div>

        <div className="favorites-header-icon">
          <Heart size={28} />
        </div>
      </div>

      {/* FAVORITE TABS */}

      <div className="favorites-tabs">

        <button
          type="button"
          className={activeTab === "products" ? "active" : ""}
          onClick={() => setActiveTab("products")}
        >
          Products ({favorites.length})
        </button>

        <button
          type="button"
          className={activeTab === "workers" ? "active" : ""}
          onClick={() => setActiveTab("workers")}
        >
          Workers
        </button>

        <button
          type="button"
          className={activeTab === "jobs" ? "active" : ""}
          onClick={() => setActiveTab("jobs")}
        >
          Jobs
        </button>

      </div>

      {/* PRODUCTS TAB */}

      {activeTab === "products" && (
        <div className="favorites-products">

          {loading ? (
            <div className="favorites-content">
              <div className="loader" />
              <h3>Loading your favorites...</h3>
            </div>
          ) : error ? (
            <div className="favorites-content">
              <Heart size={42} />

              <h3>Unable to load favorites</h3>

              <p>{error}</p>

              <button
                type="button"
                onClick={loadFavorites}
                className="primary-button"
              >
                Try again
              </button>
            </div>
          ) : favorites.length > 0 ? (
            <>
              <div className="favorites-results-heading">
                <h3>Saved products</h3>

                <span>
                  {favorites.length} saved{" "}
                  {favorites.length === 1 ? "product" : "products"}
                </span>
              </div>

              <div className="listing-grid">
                {favorites.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onFavoriteChange={handleFavoriteChange}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="favorites-content">
              <Heart size={42} />

              <h3>No favorite products yet</h3>

              <p>
                Products you save by clicking the heart
                will appear here.
              </p>
            </div>
          )}

        </div>
      )}

      {/* WORKERS TAB */}

      {activeTab === "workers" && (
        <div className="favorites-content">
          <Heart size={42} />

          <h3>No saved workers displayed</h3>

          <p>
            Worker favorites will appear here once worker
            favorite loading is connected.
          </p>
        </div>
      )}

      {/* JOBS TAB */}

      {activeTab === "jobs" && (
        <div className="favorites-content">
          <Heart size={42} />

          <h3>No saved jobs displayed</h3>

          <p>
            Job favorites will appear here once job
            favorite loading is connected.
          </p>
        </div>
      )}

    </div>
  );
}
