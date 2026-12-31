
import { Image, ImagePlus, Trash2 } from "lucide-react";

export default function Portfolio({
    workerProfile,
    items = [],
    file,
    caption,
    setCaption,
    selectImage,
    uploadImage,
    removeImage,
    saving,
    formatDate,
    goToWorker,
}) {
    return (
        <section className="content-panel">
            <h2>My Portfolio</h2>

            <p>Upload pictures that show your previous work.</p>

            {!workerProfile ? (
                <div className="empty-profile-state">
                    <Image size={32} />

                    <h3>Create your worker profile first</h3>

                    <p>
                        You need a worker profile before uploading images.
                    </p>

                    <button
                        type="button"
                        className="primary-button"
                        onClick={goToWorker}
                    >
                        Create Worker Profile
                    </button>
                </div>
            ) : workerProfile.moderation_status === "removed" ? (
                <p>
                    Portfolio management is unavailable because your worker
                    profile was removed.
                </p>
            ) : (
                <form className="form-stack" onSubmit={uploadImage}>
                    <label>
                        Portfolio Image

                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={selectImage}
                        />

                        <small>
                            JPEG, PNG or WebP. Maximum 5 MB.
                        </small>
                    </label>

                    {file && <p>Selected: {file.name}</p>}

                    <label>
                        Image Caption

                        <input
                            maxLength={300}
                            value={caption}
                            onChange={(e) => setCaption(e.target.value)}
                            placeholder="Describe this work..."
                        />
                    </label>

                    <button
                        type="submit"
                        className="primary-button"
                        disabled={saving || !file}
                    >
                        <ImagePlus size={18} />
                        {saving ? "Uploading..." : "Upload Image"}
                    </button>
                </form>
            )}

            <div className="portfolio-grid">
                {items.length ? (
                    items.map((item) => (
                        <div className="portfolio-item" key={item.id}>
                            {item.imageUrl ? (
                                <img
                                    src={item.imageUrl}
                                    alt={item.caption || "Portfolio work"}
                                />
                            ) : (
                                <div className="portfolio-image-placeholder">
                                    Image unavailable
                                </div>
                            )}

                            <div className="portfolio-item-info">
                                <p>{item.caption || "My work"}</p>

                                <span className="status-pill">
                                    {item.moderation_status}
                                </span>

                                <small>
                                    {formatDate(item.created_at)}
                                </small>

                                <button
                                    type="button"
                                    className="danger-text-button"
                                    onClick={() => removeImage(item)}
                                >
                                    <Trash2 size={15} />
                                    Remove
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <p>You have not uploaded portfolio images yet.</p>
                )}
            </div>
        </section>
    );
}
