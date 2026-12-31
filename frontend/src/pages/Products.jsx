
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import {
    Search,
    SlidersHorizontal,
    X,
    ShoppingBag,
    RefreshCw,
} from "lucide-react";

import { supabase } from "../services/supabase";

import ProductStackCarousel from "../components/ProductStackCarousel";

import "./Products.css";

const PAGE_SIZE = 12;

export default function Products() {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);

    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [condition, setCondition] = useState("");
    const [location, setLocation] = useState("");
    const [sort, setSort] = useState("newest");

    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");

    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [total, setTotal] = useState(0);
    const [refreshKey, setRefreshKey] = useState(0);

    // Prevent older requests from overwriting newer results.
    const requestId = useRef(0);

    // ==========================================
    // LOAD PRODUCT CATEGORIES
    // ==========================================

    useEffect(() => {
        let active = true;

        async function loadCategories() {
            try {
                const { data, error } = await supabase
                    .from("categories")
                    .select("*")
                    .eq("type", "product")
                    .eq("is_active", true)
                    .order("sort_order", {
                        ascending: true,
                    });

                if (error) throw error;

                if (active) {
                    setCategories(data || []);
                }
            } catch (error) {
                console.error(
                    "Category loading error:",
                    error.message
                );
            }
        }

        loadCategories();

        return () => {
            active = false;
        };
    }, []);

    // ==========================================
    // BUILD PRODUCT QUERY
    // ==========================================

    const buildQuery = useCallback(
        (pageNumber) => {
            const from = pageNumber * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            let query = supabase
                .from("products_feed")
                .select("*", {
                    count: "exact",
                });

            // SEARCH
            const term = search.trim();

            if (term) {
                const safeTerm = term
                    .replace(/[,%()]/g, " ")
                    .trim();

                if (safeTerm) {
                    query = query.or(
                        `title.ilike.%${safeTerm}%,description.ilike.%${safeTerm}%,seller_name.ilike.%${safeTerm}%`
                    );
                }
            }

            // CATEGORY
            if (category) {
                query = query.eq("category_id", category);
            }

            // CONDITION
            if (condition) {
                query = query.eq("condition", condition);
            }

            // LOCATION
            const place = location.trim();

            if (place) {
                const safePlace = place
                    .replace(/[,%()]/g, " ")
                    .trim();

                if (safePlace) {
                    query = query.or(
                        `region.ilike.%${safePlace}%,zone.ilike.%${safePlace}%,city.ilike.%${safePlace}%,area.ilike.%${safePlace}%`
                    );
                }
            }

            // SORTING
            if (sort === "price_low") {
                query = query
                    .order("price_etb", {
                        ascending: true,
                        nullsFirst: false,
                    })
                    .order("id", {
                        ascending: true,
                    });
            } else if (sort === "price_high") {
                query = query
                    .order("price_etb", {
                        ascending: false,
                        nullsFirst: false,
                    })
                    .order("id", {
                        ascending: true,
                    });
            } else if (sort === "oldest") {
                query = query
                    .order("created_at", {
                        ascending: true,
                    })
                    .order("id", {
                        ascending: true,
                    });
            } else {
                query = query
                    .order("created_at", {
                        ascending: false,
                    })
                    .order("id", {
                        ascending: true,
                    });
            }

            return query.range(from, to);
        },
        [search, category, condition, location, sort]
    );

    // ==========================================
    // LOAD PRODUCTS
    // ==========================================

    useEffect(() => {
        let active = true;

        // New filters or refresh invalidate older requests.
        const currentRequest = ++requestId.current;

        async function loadProducts() {
            setLoading(true);
            setLoadingMore(false);
            setError("");

            setProducts([]);
            setPage(0);
            setTotal(0);
            setHasMore(true);

            try {
                const {
                    data,
                    error,
                    count,
                } = await buildQuery(0);

                if (error) throw error;

                if (
                    !active ||
                    requestId.current !== currentRequest
                ) {
                    return;
                }

                const result = data || [];

                setProducts(result);
                setTotal(count || 0);
                setHasMore(result.length === PAGE_SIZE);
            } catch (err) {
                if (
                    !active ||
                    requestId.current !== currentRequest
                ) {
                    return;
                }

                console.error(
                    "Product loading error:",
                    err
                );

                setError(
                    err.message || "Could not load products."
                );

                setProducts([]);
                setHasMore(false);
            } finally {
                if (
                    active &&
                    requestId.current === currentRequest
                ) {
                    setLoading(false);
                }
            }
        }

        loadProducts();

        return () => {
            active = false;
        };
    }, [buildQuery, refreshKey]);

    // ==========================================
    // GROUP PRODUCTS BY SELLER
    // ==========================================

    const groupedProducts = useMemo(() => {
        const groups = new Map();

        products.forEach((product) => {
            // Use the seller's actual ID.
            // Fall back to available owner IDs.
            // If no seller ID exists, keep it as an individual group.

            const sellerId = String(
                product.seller_id ||
                product.owner_id ||
                product.user_id ||
                product.id
            );

            if (!groups.has(sellerId)) {
                groups.set(sellerId, []);
            }

            groups.get(sellerId).push(product);
        });

        return Array.from(groups.entries()).map(
            ([sellerId, sellerProducts]) => ({
                sellerId,
                products: sellerProducts,
            })
        );
    }, [products]);

    // ==========================================
    // LOAD MORE PRODUCTS
    // ==========================================

    async function loadMore() {
        if (
            loadingMore ||
            !hasMore ||
            loading
        ) {
            return;
        }

        const currentRequest = requestId.current;

        setLoadingMore(true);
        setError("");

        try {
            const nextPage = page + 1;

            const {
                data,
                error,
            } = await buildQuery(nextPage);

            if (error) throw error;

            // Ignore an old request after filters change.
            if (requestId.current !== currentRequest) {
                return;
            }

            const result = data || [];

            setProducts((previous) => {
                const existingIds = new Set(
                    previous.map((item) => item.id)
                );

                const newProducts = result.filter(
                    (item) => !existingIds.has(item.id)
                );

                return [...previous, ...newProducts];
            });

            setPage(nextPage);
            setHasMore(result.length === PAGE_SIZE);
        } catch (err) {
            if (requestId.current !== currentRequest) {
                return;
            }

            console.error("Load more error:", err);

            setError(
                err.message || "Could not load more products."
            );
        } finally {
            if (requestId.current === currentRequest) {
                setLoadingMore(false);
            }
        }
    }

    // ==========================================
    // CLEAR FILTERS
    // ==========================================

    function clearFilters() {
        setSearch("");
        setCategory("");
        setCondition("");
        setLocation("");
        setSort("newest");
    }

    // ==========================================
    // FILTER STATUS
    // ==========================================

    const hasFilters =
        search.trim() !== "" ||
        category !== "" ||
        condition !== "" ||
        location.trim() !== "" ||
        sort !== "newest";

    // ==========================================
    // REFRESH
    // ==========================================

    function refreshProducts() {
        if (loading) return;

        setRefreshKey((previous) => previous + 1);
    }

    // ==========================================
    // PAGE UI
    // ==========================================

    return (
        <div className="page-container product-page">

            {/* PAGE HEADER */}

            <section className="page-heading">
                <span className="section-eyebrow">
                    ETHIOPIAN MARKETPLACE
                </span>

                <h1>Explore products</h1>

                <p>
                    Discover products, compare prices, and buy
                    from sellers in your community.
                </p>
            </section>

            {/* SEARCH AND FILTER PANEL */}

            <section className="search-panel">

                {/* SEARCH */}

                <div className="search-input-wrap">
                    <Search size={20} />

                    <input
                        type="search"
                        placeholder="Search products, descriptions or sellers..."
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* FILTER GRID */}

                <div className="filter-grid">

                    {/* CATEGORY */}

                    <label>
                        Category

                        <select
                            value={category}
                            onChange={(event) =>
                                setCategory(event.target.value)
                            }
                        >
                            <option value="">
                                All categories
                            </option>

                            {categories.map((item) => (
                                <option
                                    key={item.id}
                                    value={item.id}
                                >
                                    {item.name_en}
                                    {item.name_am
                                        ? ` / ${item.name_am}`
                                        : ""}
                                </option>
                            ))}
                        </select>
                    </label>

                    {/* CONDITION */}

                    <label>
                        Condition

                        <select
                            value={condition}
                            onChange={(event) =>
                                setCondition(event.target.value)
                            }
                        >
                            <option value="">
                                All conditions
                            </option>

                            <option value="new">
                                New
                            </option>

                            <option value="used">
                                Used
                            </option>
                        </select>
                    </label>

                    {/* LOCATION */}

                    <label>
                        Location

                        <input
                            type="text"
                            placeholder="Region, zone, city or area"
                            value={location}
                            onChange={(event) =>
                                setLocation(event.target.value)
                            }
                        />
                    </label>

                    {/* SORT */}

                    <label>
                        Sort by

                        <select
                            value={sort}
                            onChange={(event) =>
                                setSort(event.target.value)
                            }
                        >
                            <option value="newest">
                                Newest first
                            </option>

                            <option value="oldest">
                                Oldest first
                            </option>

                            <option value="price_low">
                                Price: low to high
                            </option>

                            <option value="price_high">
                                Price: high to low
                            </option>
                        </select>
                    </label>
                </div>

                {/* FILTER ACTIONS */}

                <div className="filter-actions">

                    <span>
                        <SlidersHorizontal size={16} />
                        {total.toLocaleString()} products found
                    </span>

                    <div className="filter-action-buttons">

                        <button
                            type="button"
                            className="clear-filter-button"
                            onClick={refreshProducts}
                            disabled={loading}
                        >
                            <RefreshCw size={15} />
                            Refresh
                        </button>

                        {hasFilters && (
                            <button
                                type="button"
                                className="clear-filter-button"
                                onClick={clearFilters}
                            >
                                <X size={15} />
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {/* ERROR */}

            {error && (
                <div className="error-message">
                    <span>{error}</span>

                    <button
                        type="button"
                        onClick={refreshProducts}
                    >
                        Try again
                    </button>
                </div>
            )}

            {/* LOADING */}

            {loading ? (
                <div className="loading-section">
                    <div className="loader" />
                    <p>Loading products...</p>
                </div>
            ) : groupedProducts.length > 0 ? (
                <>
                    {/* THREE-CARD SELLER SIDE-PEEK */}

                    <div className="listing-grid product-results-list">
                        {groupedProducts.map((group) => (
                            <ProductStackCarousel
                                key={group.sellerId}
                                products={group.products}
                                productCount={group.products.length}
                            />
                        ))}
                    </div>

                    {/* LOAD MORE */}

                    {hasMore && (
                        <div className="load-more-wrap">
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={loadMore}
                                disabled={loadingMore}
                            >
                                {loadingMore
                                    ? "Loading..."
                                    : "Load more products"}
                            </button>
                        </div>
                    )}

                    {/* RESULTS COUNT */}

                    <p className="products-results-count">
                        Showing {products.length} of {total} products
                        {" · "}
                        {groupedProducts.length} sellers
                    </p>
                </>
            ) : (
                /* EMPTY STATE */

                <div className="empty-state">
                    <ShoppingBag size={42} />

                    <h2>No products found</h2>

                    <p>
                        We couldn't find products matching your search.
                        Try changing your search or filters.
                    </p>

                    <button
                        type="button"
                        className="primary-button"
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                </div>
            )}
        </div>
    );
}
