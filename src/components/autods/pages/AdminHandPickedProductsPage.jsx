import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { LuBadgeCheck, LuLoader, LuPencil, LuPlus, LuRefreshCcw, LuTrash2, LuX } from "react-icons/lu";
import { selectUserRole } from "../../../store/selectors/AuthSelectors";
import { toast } from "../../../utils/toast";
import { MARKETPLACE_COUNTRIES } from "../constants";
import ConfirmModal from "../ConfirmModal";
import { getAdminCategories } from "../../../services/CategoryService";
import {
  createAdminHandPickedProduct,
  deleteAdminHandPickedProduct,
  getAdminHandPickedProducts,
  resolveAliExpressProduct,
  updateAdminHandPickedProduct,
} from "../../../services/CuratedProductService";
import { compareGridValues } from "../helpers";
import GridSortHeader from "../GridSortHeader";
import AdminPagination from "../AdminPagination";

const emptyForm = {
  url_or_id: "",
  category_id: "",
  country: "US",
  sort_order: 0,
  is_active: true,
};

function AdminHandPickedProductsPage() {
  const role = useSelector(selectUserRole);
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [previews, setPreviews] = useState([]);
  const [multiUrls, setMultiUrls] = useState("");
  const [resolving, setResolving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [sortBy, setSortBy] = useState("sort_order");
  const [sortDirection, setSortDirection] = useState("asc");

  const handleSort = (columnId) => {
    if (sortBy === columnId) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(columnId);
      const isDescDefault = ["price"].includes(columnId);
      setSortDirection(isDescDefault ? "desc" : "asc");
    }
  };

  const sortedProducts = useMemo(() => {
    const list = [...products];
    list.sort((left, right) => {
      let aVal = left[sortBy];
      let bVal = right[sortBy];

      if (sortBy === "product") {
        aVal = left.title;
        bVal = right.title;
      } else if (sortBy === "category") {
        aVal = left.category?.name ?? "";
        bVal = right.category?.name ?? "";
      } else if (sortBy === "country") {
        aVal = left.country;
        bVal = right.country;
      } else if (sortBy === "price") {
        aVal = left.price;
        bVal = right.price;
      } else if (sortBy === "sort_order") {
        aVal = left.sort_order ?? 0;
        bVal = right.sort_order ?? 0;
      } else if (sortBy === "status") {
        aVal = left.is_active ? 1 : 0;
        bVal = right.is_active ? 1 : 0;
      }

      return compareGridValues(aVal, bVal, sortDirection);
    });
    return list;
  }, [products, sortBy, sortDirection]);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  const totalPages = Math.max(1, Math.ceil(sortedProducts.length / perPage));
  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * perPage;
    return sortedProducts.slice(start, start + perPage);
  }, [sortedProducts, page, perPage]);

  useEffect(() => {
    if (role && role !== "super_admin") {
      navigate("/");
    }
  }, [role, navigate]);

  const loadProducts = () => {
    getAdminHandPickedProducts()
      .then((res) => setProducts(res.data?.hand_picked_products ?? []))
      .catch(() => toast.error("Failed to load hand-picked products."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (role === "super_admin") {
      getAdminCategories()
        .then((res) => setCategories(res.data?.categories ?? []))
        .catch(() => {});
      loadProducts();
    }
  }, [role]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setMultiUrls("");
    setPreviews([]);
    setModalOpen(true);
  };

  const openEdit = (product) => {
    setEditingId(product.id);
    setForm({
      url_or_id: product.aliexpress_url ?? "",
      category_id: product.category_id ? String(product.category_id) : "",
      country: product.country ?? "US",
      sort_order: product.sort_order ?? 0,
      is_active: product.is_active ?? true,
    });
    setPreviews([{
      title: product.title,
      image_url: product.image_url,
      price: product.price,
      currency: product.currency,
      seller: product.seller,
      listing_url: product.listing_url,
      aliexpress_product_id: product.aliexpress_product_id,
      aliexpress_url: product.aliexpress_url,
      rating: product.rating ?? null,
      reviews_count: product.reviews_count ?? null,
    }]);
    setModalOpen(true);
  };

  const fetchPreview = async () => {
    if (!form.url_or_id.trim()) {
      toast.warn("Paste an AliExpress product link or ID first.");
      return;
    }

    setResolving(true);
    try {
      const res = await resolveAliExpressProduct(form.url_or_id.trim(), form.country);
      setPreviews(res.data?.product ? [res.data.product] : []);
      toast.success("Product fetched from AliExpress.");
    } catch (err) {
      setPreviews([]);
      toast.error(err.response?.data?.error ?? "Could not fetch that product.");
    } finally {
      setResolving(false);
    }
  };

  const fetchMultiPreview = async () => {
    const links = [...new Set(multiUrls.split("\n").map((line) => line.trim()).filter(Boolean))];
    if (!links.length) {
      toast.warn("Paste at least one AliExpress product link or ID.");
      return;
    }

    setResolving(true);
    const resolved = [];
    let failed = 0;

    for (const link of links) {
      try {
        const res = await resolveAliExpressProduct(link, form.country);
        if (res.data?.product) {
          resolved.push(res.data.product);
        } else {
          failed++;
        }
      } catch {
        failed++;
      }
    }

    setPreviews(resolved);
    setResolving(false);

    if (resolved.length) {
      toast.success(`Fetched ${resolved.length} product${resolved.length > 1 ? "s" : ""} from AliExpress.${failed ? ` ${failed} failed.` : ""}`);
    } else {
      toast.error("Could not fetch any of those products.");
    }
  };

  const removePreview = (index) => {
    setPreviews(previews.filter((_, i) => i !== index));
  };

  const saveProduct = async () => {
    if (!form.country) {
      toast.warn("Select a target country.");
      return;
    }

    if (editingId) {
      if (!previews[0]) {
        toast.warn("Fetch the AliExpress product before saving.");
        return;
      }

      const p = previews[0];
      const dup = products.find((existing) => existing.id !== editingId && (
        (p.aliexpress_product_id && String(existing.aliexpress_product_id) === String(p.aliexpress_product_id)) ||
        (p.title && existing.title && existing.title.trim().toLowerCase() === p.title.trim().toLowerCase())
      ));
      if (dup) {
        const reason = (p.aliexpress_product_id && String(dup.aliexpress_product_id) === String(p.aliexpress_product_id))
          ? `same item ID (${p.aliexpress_product_id})`
          : `same name ("${p.title}")`;
        toast.error(`Cannot save: product with ${reason} already exists.`);
        return;
      }

      setSaving(true);
      try {
        await updateAdminHandPickedProduct(editingId, {
          ...previews[0],
          category_id: form.category_id ? Number(form.category_id) : null,
          country: form.country,
          sort_order: Number(form.sort_order) || 0,
          is_active: form.is_active,
        });
        toast.success("Hand-picked product updated.");
        setModalOpen(false);
        loadProducts();
      } catch (err) {
        const message = err.response?.data?.message
          ?? Object.values(err.response?.data?.errors ?? {})[0]?.[0]
          ?? err.response?.data?.error
          ?? "Save failed.";
        toast.error(message);
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!previews.length) {
      toast.warn("Fetch at least one product before saving.");
      return;
    }

    // Check duplicate item ID or name against existing products
    for (const preview of previews) {
      const dup = products.find((existing) => (
        (preview.aliexpress_product_id && String(existing.aliexpress_product_id) === String(preview.aliexpress_product_id)) ||
        (preview.title && existing.title && existing.title.trim().toLowerCase() === preview.title.trim().toLowerCase())
      ));
      if (dup) {
        const reason = (preview.aliexpress_product_id && String(dup.aliexpress_product_id) === String(preview.aliexpress_product_id))
          ? `same item ID (${preview.aliexpress_product_id})`
          : `same name ("${preview.title}")`;
        toast.error(`Cannot add product: an item with ${reason} already exists.`);
        return;
      }
    }

    // Also check for duplicates within the current batch of previews
    const seenIds = new Set();
    const seenTitles = new Set();
    for (const preview of previews) {
      const idKey = preview.aliexpress_product_id ? String(preview.aliexpress_product_id) : null;
      const titleKey = preview.title ? preview.title.trim().toLowerCase() : null;
      if (idKey && seenIds.has(idKey)) {
        toast.error(`Cannot add: duplicate item ID (${idKey}) found in selection.`);
        return;
      }
      if (titleKey && seenTitles.has(titleKey)) {
        toast.error(`Cannot add: duplicate product name ("${preview.title}") found in selection.`);
        return;
      }
      if (idKey) seenIds.add(idKey);
      if (titleKey) seenTitles.add(titleKey);
    }

    setSaving(true);
    const baseSortOrder = Number(form.sort_order) || 0;
    const results = await Promise.allSettled(
      previews.map((product, index) => createAdminHandPickedProduct({
        ...product,
        category_id: form.category_id ? Number(form.category_id) : null,
        country: form.country,
        sort_order: baseSortOrder + index,
        is_active: form.is_active,
      })),
    );
    setSaving(false);

    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failedPromises = results.filter((r) => r.status === "rejected");

    if (succeeded) {
      toast.success(`Added ${succeeded} hand-picked product${succeeded > 1 ? "s" : ""}.${failedPromises.length ? ` ${failedPromises.length} failed.` : ""}`);
      if (failedPromises.length) {
        const firstErr = failedPromises[0].reason?.response?.data?.error
          || failedPromises[0].reason?.response?.data?.message;
        if (firstErr) toast.error(firstErr);
      }
      setModalOpen(false);
      loadProducts();
    } else {
      const firstErr = failedPromises[0]?.reason?.response?.data?.error
        || failedPromises[0]?.reason?.response?.data?.message
        || "Failed to add the product(s).";
      toast.error(firstErr);
    }
  };

  const confirmDeleteProduct = async () => {
    if (!deleteConfirm) {
      return;
    }

    setDeleting(true);
    try {
      await deleteAdminHandPickedProduct(deleteConfirm.id);
      toast.success("Hand-picked product deleted.");
      setDeleteConfirm(null);
      loadProducts();
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  if (role !== "super_admin") {
    return null;
  }

  return (
    <section className="admin-page admin-curated-page">
      <header className="admin-page__hero admin-page__hero--split">
        <div>
          <span className="admin-page__eyebrow"><LuBadgeCheck /> Hand-Picked Products</span>
          <h1>Manage Hand-Picked Products</h1>
          <p>Add AliExpress products to the Hand-Picked Products feed by category and country.</p>
        </div>
        <button type="button" className="admin-page__btn admin-page__btn--primary" onClick={openCreate}>
          <LuPlus />
          <span>Add Product</span>
        </button>
      </header>

      {loading ? (
        <div className="admin-page__loading card-wrapper">
          <LuLoader className="spin-icon" />
          <span>Loading hand-picked products…</span>
        </div>
      ) : (
        <div className="admin-clients-page__table card-wrapper">
          <table className="admin-table admin-curated-table">
            <thead>
              <tr>
                <th className="admin-curated-table__col-product" style={{ cursor: "pointer" }} onClick={() => handleSort("product")}>
                  <GridSortHeader columnId="product" label="Product" sortBy={sortBy} sortDirection={sortDirection} onSort={handleSort} />
                </th>
                <th className="admin-curated-table__col-category" style={{ cursor: "pointer" }} onClick={() => handleSort("category")}>
                  <GridSortHeader columnId="category" label="Category" sortBy={sortBy} sortDirection={sortDirection} onSort={handleSort} />
                </th>
                <th className="admin-curated-table__col-country" style={{ cursor: "pointer" }} onClick={() => handleSort("country")}>
                  <GridSortHeader columnId="country" label="Country" sortBy={sortBy} sortDirection={sortDirection} onSort={handleSort} />
                </th>
                <th className="admin-curated-table__col-price" style={{ cursor: "pointer" }} onClick={() => handleSort("price")}>
                  <GridSortHeader columnId="price" label="Price" sortBy={sortBy} sortDirection={sortDirection} onSort={handleSort} />
                </th>
                <th className="admin-curated-table__col-sort" style={{ cursor: "pointer" }} onClick={() => handleSort("sort_order")}>
                  <GridSortHeader columnId="sort_order" label="Sort" sortBy={sortBy} sortDirection={sortDirection} onSort={handleSort} />
                </th>
                <th className="admin-curated-table__col-status" style={{ cursor: "pointer" }} onClick={() => handleSort("status")}>
                  <GridSortHeader columnId="status" label="Status" sortBy={sortBy} sortDirection={sortDirection} onSort={handleSort} />
                </th>
                <th className="admin-curated-table__col-actions" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {paginatedProducts.length ? paginatedProducts.map((product) => {
                const productUrl = product.aliexpress_url || product.listing_url;
                return (
                  <tr key={product.id}>
                    <td className="admin-curated-table__cell-product">
                      <div className="admin-curated-page__product">
                        {product.image_url ? (
                          productUrl ? (
                            <a
                              href={productUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="admin-curated-page__product-img-link"
                              title="Open AliExpress product in new tab"
                            >
                              <img src={product.image_url} alt={product.title} referrerPolicy="no-referrer" />
                            </a>
                          ) : (
                            <img src={product.image_url} alt={product.title} referrerPolicy="no-referrer" />
                          )
                        ) : null}
                        {productUrl ? (
                          <a
                            href={productUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="admin-curated-page__product-link"
                            title={product.title}
                          >
                            {product.title}
                          </a>
                        ) : (
                          <span className="admin-curated-page__product-title" title={product.title}>
                            {product.title}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="admin-curated-table__cell-category">
                      <div className="admin-curated-table__text-wrap">
                        {product.category?.name ?? "—"}
                      </div>
                    </td>
                    <td className="admin-curated-table__cell-country">
                      <div className="admin-curated-table__text-wrap">
                        {product.country}
                      </div>
                    </td>
                    <td className="admin-curated-table__cell-price">
                      {product.currency} {Number(product.price).toFixed(2)}
                    </td>
                    <td className="admin-curated-table__cell-sort">
                      {product.sort_order ?? 0}
                    </td>
                    <td className="admin-curated-table__cell-status">
                      <span className={product.is_active ? "admin-badge admin-badge--success" : "admin-badge admin-badge--muted"}>
                        {product.is_active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="admin-curated-table__cell-actions">
                      <div className="admin-clients-page__actions">
                        <button type="button" className="orders-icon-btn" onClick={() => openEdit(product)} aria-label="Edit product">
                          <LuPencil />
                        </button>
                        <button type="button" className="orders-icon-btn" onClick={() => setDeleteConfirm(product)} aria-label="Delete product">
                          <LuTrash2 />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr>
                  <td colSpan={7} className="admin-table__empty">No hand-picked products yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <AdminPagination
        currentPage={page}
        lastPage={totalPages}
        total={sortedProducts.length}
        perPage={perPage}
        onPageChange={setPage}
        onPerPageChange={setPerPage}
        entityName="products"
      />

      {modalOpen ? (
        <div className="orders-modal">
          <div className="orders-modal__backdrop" onClick={() => setModalOpen(false)} />
          <div className="orders-modal__card admin-modal admin-curated-modal">
            <button type="button" className="ap-portal-dialog-close" aria-label="Close dialog" title="Close" disabled={saving} onClick={() => setModalOpen(false)}>
              <LuX aria-hidden="true" />
            </button>
            <h3>{editingId ? "Edit Hand-Picked Product" : "Add Hand-Picked Products"}</h3>

            <div className="admin-modal__grid">
              <div className="marketplace-settings__field admin-modal__full admin-curated-modal__source">
                <label htmlFor="handpicked-product-source">{editingId ? "AliExpress product link or ID" : "AliExpress product links or IDs (one per line)"}</label>
                <div className="admin-curated-page__resolve-row">
                  {editingId ? (
                    <input
                      id="handpicked-product-source"
                      className="marketplace-settings__control"
                      value={form.url_or_id}
                      onChange={(e) => setForm({ ...form, url_or_id: e.target.value })}
                      placeholder="https://www.aliexpress.com/item/1005001234567890.html"
                    />
                  ) : (
                    <textarea
                      id="handpicked-product-source"
                      className="marketplace-settings__control"
                      rows={4}
                      value={multiUrls}
                      onChange={(e) => setMultiUrls(e.target.value)}
                      placeholder={"https://www.aliexpress.com/item/1005001234567890.html\nhttps://www.aliexpress.com/item/1005009876543210.html"}
                    />
                  )}
                  <button
                    type="button"
                    className="admin-page__btn admin-page__btn--ghost"
                    disabled={resolving}
                    onClick={editingId ? fetchPreview : fetchMultiPreview}
                  >
                    {resolving ? <LuLoader className="spin-icon" /> : <LuRefreshCcw />}
                    <span>Fetch</span>
                  </button>
                </div>
              </div>

              {previews.length ? (
                <div className="admin-curated-page__preview-list admin-modal__full">
                  {previews.map((product, index) => (
                    <div className="admin-curated-page__preview" key={product.aliexpress_product_id ?? index}>
                      {product.image_url ? <img src={product.image_url} alt={product.title} referrerPolicy="no-referrer" /> : null}
                      <div>
                        <strong>{product.title}</strong>
                        <span>{product.currency} {Number(product.price).toFixed(2)}{product.seller ? ` · ${product.seller}` : ""}{product.rating ? ` · ★ ${product.rating} (${product.reviews_count || 0})` : ""}</span>
                      </div>
                      {!editingId ? (
                        <button type="button" className="orders-icon-btn" aria-label="Remove product" onClick={() => removePreview(index)}>
                          <LuTrash2 />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              <label className="marketplace-settings__field">
                <span>Category</span>
                <select className="marketplace-settings__control" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </label>

              <label className="marketplace-settings__field">
                <span>Country</span>
                <select className="marketplace-settings__control" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                  {MARKETPLACE_COUNTRIES.map((country) => (
                    <option key={country.code} value={country.code}>{country.label}</option>
                  ))}
                </select>
              </label>

              <label className="marketplace-settings__field admin-modal__full">
                <span>Sort Order</span>
                <input type="number" min="0" className="marketplace-settings__control" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} />
              </label>
            </div>

            <label className="marketplace-settings__field admin-modal__checkbox">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              <span>Active (visible to users)</span>
            </label>

            <div className="admin-modal__footer">
              <button type="button" className="admin-page__btn admin-page__btn--ghost" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="button" className="admin-page__btn admin-page__btn--primary" disabled={saving || !previews.length} onClick={saveProduct}>
                {saving
                  ? "Saving…"
                  : !editingId && previews.length > 1
                    ? `Add ${previews.length} Products`
                    : "Save Product"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteConfirm)}
        title={`Delete ${deleteConfirm?.title ?? "this product"}?`}
        confirmLabel="Delete"
        saving={deleting}
        onConfirm={confirmDeleteProduct}
        onClose={() => setDeleteConfirm(null)}
      />
    </section>
  );
}

export default AdminHandPickedProductsPage;
