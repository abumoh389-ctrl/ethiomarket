
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
    ArrowLeft,
    ShoppingBag,
    PackageSearch,
    RefreshCw,
} from "lucide-react";

import { supabase } from "../services/supabase";
import ProductCard from "../components/ProductCard";

import "./SellerProducts.css";

export default function SellerProducts() {
    const { sellerId } = useParams();

    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [retryCount, setRetryCount] = useState(0);

    // =====================================
    // LOAD PRODUCTS FROM ONE SELLER
    // =====================================

    useEffect(() => {
        let active = true;

        async function fetchSellerProducts() {
            setLoading(true);
            setError("");
            setProducts([]);

            if (!sellerId) {
                setError("Seller ID is missing from the page URL.");
                setLoading(false);
                return;
            }

            try {
                const { data, error } = await supabase
                    .from("products_feed")
                    .select("*")
                    .eq("seller_id", sellerId)
                    .order("created_at", {
                        ascending: false,
                    });

                if (error) {
                    throw error;
                }

                if (active) {
                    setProducts(data || []);

                    console.log(
                        "Seller ID:",
                        sellerId
                    );

                    console.log(
                        "Seller products:",
                        data
                    );
                }

            } catch (err) {
                console.error(
                    "Seller products loading error:",
                    err
                );

                if (active) {
                    setError(
                        err.message ||
                        "Unable to load seller products."
                    );
                }

            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        fetchSellerProducts();

        return () => {
            active = false;
        };

    }, [sellerId, retryCount]);

    // =====================================
    // SELLER NAME
    // =====================================

    const sellerName =
        products[0]?.seller_name ||
        "Marketplace member";

    // =====================================
    // RETRY
    // =====================================

    function handleRetry() {
        setRetryCount((previous) => previous + 1);
    }

    // =====================================
    // PAGE
    // =====================================

    return (
        <div className="seller-products-page">

            {/* BACK BUTTON */}

            <Link
                to="/"
                className="seller-products-back"
            >
                <ArrowLeft size={18} />
                Back to marketplace
            </Link>

            {/* SELLER HEADER */}

            <section className="seller-products-header">

                <div className="seller-products-icon">
                    <ShoppingBag size={26} />
                </div>

                <div className="seller-products-heading">

                    <span className="seller-products-eyebrow">
                        SELLER COLLECTION
                    </span>

                    <h1>
                        {sellerName}'s Products
                    </h1>

                    <p>
                        Explore all products posted by this seller.
                    </p>

                </div>

            </section>

            {/* LOADING */}

            {loading && (
                <div className="seller-products-message">

                    <div className="seller-products-loader" />

                    <p>
                        Loading seller products...
                    </p>

                </div>
            )}

            {/* ERROR */}

            {!loading && error && (
                <div className="seller-products-message seller-products-error">

                    <PackageSearch size={35} />

                    <h3>
                        Unable to load products
                    </h3>

                    <p>
                        {error}
                    </p>

                    <button
                        type="button"
                        onClick={handleRetry}
                        className="seller-products-retry"
                    >
                        <RefreshCw size={16} />
                        Try again
                    </button>

                </div>
            )}

            {/* PRODUCT COUNT */}

            {!loading &&
                !error &&
                products.length > 0 && (

                    <div className="seller-products-toolbar">

                        <div>
                            <strong>
                                {products.length}
                            </strong>

                            <span>
                                {products.length === 1
                                    ? " Product"
                                    : " Products"}
                            </span>
                        </div>

                        <span className="seller-products-sort">
                            Newest first
                        </span>

                    </div>
                )}

            {/* NO PRODUCTS */}

            {!loading &&
                !error &&
                products.length === 0 && (

                    <div className="seller-products-empty">

                        <PackageSearch size={42} />

                        <h3>
                            No products found
                        </h3>

                        <p>
                            This seller has no products available to display.
                        </p>

                        <Link
                            to="/products"
                            className="seller-products-browse"
                        >
                            Browse marketplace
                        </Link>

                    </div>
                )}

            {/* SELLER PRODUCTS GRID */}

            {!loading &&
                !error &&
                products.length > 0 && (

                    <section className="seller-products-content">

                        <div className="seller-products-grid">

                            {products.map((product) => (
                                <ProductCard
                                    key={product.id}
                                    product={product}
                                />
                            ))}

                        </div>

                    </section>
                )}

        </div>
    );
}
