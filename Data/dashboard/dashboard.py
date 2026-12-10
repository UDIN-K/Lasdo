"""Dashboard analisis booking Lasdo Family Futsal.

Dashboard Streamlit ini menyajikan analisis dari
`adjusment_table_analysis.ipynb`: KPI okupansi, pola jam dan hari,
perbandingan hari kerja/akhir pekan/libur, penggunaan futsal/acara, musim,
tren bulanan, long weekend, dan pemeriksaan kualitas data.

Sumber data:
    - Default: `Data/dataset/processed/data_booking_per_jam.csv` relatif terhadap root repository.
    - Unggahan CSV: file unggahan menggantikan sumber default selama sesi.

Cara menjalankan dari root repository:
    streamlit run Data/dashboard/dashboard.py

Dependensi runtime: streamlit, pandas, dan altair.

Skema CSV wajib: tanggal, hari, musim, jam_mulai, jam_selesai, slot_jam,
is_weekend, is_libur_nasional, jenis_penggunaan, jumlah_booking,
status_terisi, sumber_data.

Catatan penting: CSV bawaan proyek ditandai `dummy_simulasi` dan seluruh
datanya bersifat sintetis. Unggah data primer dari UMKM untuk pemantauan
operasional nyata. Okupansi dihitung dari `status_terisi`; `jumlah_booking`
ditampilkan dan divalidasi terpisah agar tidak menjadi sumber data leakage.
"""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

import altair as alt
import pandas as pd
import streamlit as st


REQUIRED_COLUMNS = [
    "tanggal", "hari", "musim", "jam_mulai", "jam_selesai", "slot_jam",
    "is_weekend", "is_libur_nasional", "jenis_penggunaan", "jumlah_booking",
    "status_terisi", "sumber_data",
]
DAY_ORDER = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
FLAG_LABELS = {0: "Tidak", 1: "Ya"}
DEFAULT_CSV = Path(__file__).resolve().parent.parent / "dataset" / "processed" / "data_booking_per_jam.csv"


def load_csv(source: bytes | Path) -> pd.DataFrame:
    """Baca CSV dari bytes unggahan atau dari path lokal.

    Args:
        source: Isi file dalam bytes atau lokasi file CSV.

    Returns:
        DataFrame mentah setelah seluruh kolom wajib ditemukan.

    Raises:
        ValueError: Jika CSV tidak dapat dibaca atau kolom wajib tidak lengkap.
    """
    try:
        if isinstance(source, bytes):
            data = pd.read_csv(BytesIO(source))
        else:
            data = pd.read_csv(source)
    except (OSError, UnicodeDecodeError, pd.errors.ParserError) as error:
        raise ValueError(f"CSV tidak dapat dibaca: {error}") from error

    missing_columns = [column for column in REQUIRED_COLUMNS if column not in data.columns]
    if missing_columns:
        raise ValueError("Kolom wajib tidak ditemukan: " + ", ".join(missing_columns))
    return data


def prepare_data(data: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    """Normalisasi tipe data dan hitung temuan kualitas dasar.

    Baris dengan tanggal tidak valid dikeluarkan dari analisis, tetapi tetap
    dilaporkan agar masalah sumber data tidak tersembunyi.

    Args:
        data: DataFrame mentah yang sudah memenuhi skema CSV wajib.

    Returns:
        DataFrame siap analisis dan ringkasan hitungan kualitas data.
    """
    result = data.copy()
    row_count_before = len(result)
    result["tanggal"] = pd.to_datetime(result["tanggal"], errors="coerce")
    invalid_dates = int(result["tanggal"].isna().sum())
    result = result.dropna(subset=["tanggal"]).copy()

    numeric_columns = [
        "slot_jam", "is_weekend", "is_libur_nasional", "jumlah_booking", "status_terisi"
    ]
    for column in numeric_columns:
        result[column] = pd.to_numeric(result[column], errors="coerce")

    binary_columns = ["is_weekend", "is_libur_nasional", "status_terisi"]
    invalid_binary_values = sum(
        int((~result[column].isin([0, 1])).sum()) for column in binary_columns
    )
    for column in binary_columns:
        result[column] = result[column].fillna(0).astype(int)
    result["slot_jam"] = result["slot_jam"].fillna(-1).astype(int)
    result["jumlah_booking"] = result["jumlah_booking"].fillna(0)
    for column in ["hari", "musim", "jenis_penggunaan", "sumber_data"]:
        result[column] = result[column].fillna("Tidak diketahui").astype(str)

    result["kategori_hari"] = "Hari kerja"
    result.loc[result["is_weekend"].eq(1), "kategori_hari"] = "Akhir pekan"
    result.loc[result["is_libur_nasional"].eq(1), "kategori_hari"] = "Hari libur nasional"
    result["bulan"] = result["tanggal"].dt.to_period("M").dt.to_timestamp()
    result = result.sort_values(["tanggal", "slot_jam"]).reset_index(drop=True)

    quality = {
        "baris_awal": row_count_before,
        "tanggal_invalid": invalid_dates,
        "nilai_kosong": int(data[REQUIRED_COLUMNS].isna().sum().sum()),
        "duplikasi_tanggal_slot": int(result.duplicated(["tanggal", "slot_jam"]).sum()),
        "booking_status_berbeda": int(
            result["jumlah_booking"].ne(result["status_terisi"]).sum()
        ),
        "flag_weekend_tidak_sesuai": int(
            result["is_weekend"].ne(result["tanggal"].dt.dayofweek.ge(5).astype(int)).sum()
        ),
        "flag_bukan_biner": invalid_binary_values,
    }
    return result, quality


def filter_data(data: pd.DataFrame) -> pd.DataFrame:
    """Tampilkan filter sidebar dan kembalikan subset yang dipilih pengguna.

    Filter meliputi periode tanggal, hari, jenis penggunaan, akhir pekan,
    dan status libur nasional.

    Args:
        data: DataFrame yang sudah dinormalisasi.

    Returns:
        Salinan DataFrame yang sesuai pilihan filter sidebar.
    """
    st.sidebar.header("Filter analisis")
    min_date = data["tanggal"].min().date()
    max_date = data["tanggal"].max().date()
    date_selection = st.sidebar.date_input(
        "Periode tanggal",
        value=(min_date, max_date),
        min_value=min_date,
        max_value=max_date,
        format="DD/MM/YYYY",
    )
    if isinstance(date_selection, (tuple, list)):
        start_date, end_date = date_selection[0], date_selection[-1]
    else:
        start_date = end_date = date_selection

    day_options = [day for day in DAY_ORDER if day in data["hari"].unique()]
    selected_days = st.sidebar.multiselect("Hari", day_options, default=day_options)
    usage_options = sorted(data["jenis_penggunaan"].unique().tolist())
    selected_usage = st.sidebar.multiselect(
        "Jenis penggunaan", usage_options, default=usage_options
    )
    selected_weekend = st.sidebar.multiselect(
        "Akhir pekan", [0, 1], default=[0, 1], format_func=lambda value: FLAG_LABELS[value]
    )
    selected_holidays = st.sidebar.multiselect(
        "Libur nasional", [0, 1], default=[0, 1], format_func=lambda value: FLAG_LABELS[value]
    )

    mask = data["tanggal"].dt.date.between(start_date, end_date)
    mask &= data["hari"].isin(selected_days)
    mask &= data["jenis_penggunaan"].isin(selected_usage)
    mask &= data["is_weekend"].isin(selected_weekend)
    mask &= data["is_libur_nasional"].isin(selected_holidays)
    return data.loc[mask].copy()


def make_hourly_chart(data: pd.DataFrame) -> alt.Chart:
    """Buat grafik interaktif okupansi untuk setiap slot jam operasional.

    Args:
        data: DataFrame terfilter.

    Returns:
        Grafik garis Altair dengan tooltip jam, okupansi, dan jumlah slot.
    """
    hourly = (
        data.groupby("slot_jam", as_index=False)
        .agg(okupansi=("status_terisi", "mean"), jumlah_slot=("status_terisi", "size"))
    )
    hourly["okupansi_pct"] = hourly["okupansi"] * 100
    hourly["rentang_jam"] = hourly["slot_jam"].map(
        lambda hour: f"{hour:02d}:00-{hour + 1:02d}:00"
    )
    return (
        alt.Chart(hourly)
        .mark_line(point=alt.OverlayMarkDef(filled=True, size=70), strokeWidth=3)
        .encode(
            x=alt.X("rentang_jam:N", title="Slot waktu", sort=alt.SortField("slot_jam")),
            y=alt.Y("okupansi_pct:Q", title="Okupansi (%)", scale=alt.Scale(domain=[0, 100])),
            tooltip=[
                alt.Tooltip("rentang_jam:N", title="Waktu"),
                alt.Tooltip("okupansi_pct:Q", title="Okupansi", format=".1f"),
                alt.Tooltip("jumlah_slot:Q", title="Jumlah slot"),
            ],
            color=alt.value("#147D64"),
        )
        .properties(height=290)
    )


def make_day_hour_heatmap(data: pd.DataFrame) -> alt.Chart:
    """Buat heatmap okupansi berdasarkan hari dan slot jam.

    Args:
        data: DataFrame terfilter.

    Returns:
        Grafik heatmap Altair dengan tooltip dan skala okupansi 0-100 persen.
    """
    summary = (
        data.groupby(["hari", "slot_jam"], as_index=False, observed=True)
        .agg(okupansi=("status_terisi", "mean"))
    )
    summary["okupansi_pct"] = summary["okupansi"] * 100
    return (
        alt.Chart(summary)
        .mark_rect(cornerRadius=2)
        .encode(
            x=alt.X("slot_jam:O", title="Jam mulai", sort=list(range(6, 24))),
            y=alt.Y("hari:N", title="Hari", sort=DAY_ORDER),
            color=alt.Color(
                "okupansi_pct:Q",
                title="Okupansi (%)",
                scale=alt.Scale(domain=[0, 100], range=["#F2C14E", "#147D64"]),
            ),
            tooltip=[
                alt.Tooltip("hari:N", title="Hari"),
                alt.Tooltip("slot_jam:O", title="Jam mulai"),
                alt.Tooltip("okupansi_pct:Q", title="Okupansi", format=".1f"),
            ],
        )
        .properties(height=250)
    )


def show_quality_panel(data: pd.DataFrame, quality: dict[str, int]) -> None:
    """Tampilkan metrik kelengkapan, konsistensi, dan anomali data.

    Args:
        data: DataFrame terfilter untuk konteks periode yang ditampilkan.
        quality: Hasil awal pemeriksaan dari `prepare_data`.

    Returns:
        None. Fungsi merender panel pemeriksaan kualitas Streamlit.
    """
    st.subheader("Kualitas data")
    missing = quality["nilai_kosong"]
    duplicate_count = int(data.duplicated(["tanggal", "slot_jam"]).sum())
    booking_mismatch = int(data["jumlah_booking"].ne(data["status_terisi"]).sum())
    expected_weekend = data["tanggal"].dt.dayofweek.ge(5).astype(int)
    weekend_mismatch = int(data["is_weekend"].ne(expected_weekend).sum())

    first_row = st.columns(3)
    first_row[0].metric("Nilai kosong", f"{missing:,}")
    first_row[1].metric("Slot duplikat", f"{duplicate_count:,}")
    first_row[2].metric("Booking/status beda", f"{booking_mismatch:,}")
    second_row = st.columns(2)
    second_row[0].metric("Flag weekend keliru", f"{weekend_mismatch:,}")
    second_row[1].metric("Tanggal tidak valid", f"{quality['tanggal_invalid']:,}")

    if quality["flag_bukan_biner"]:
        st.warning(f"Ditemukan {quality['flag_bukan_biner']:,} nilai flag di luar rentang 0/1.")
    if not any([
        missing, duplicate_count, booking_mismatch, weekend_mismatch,
        quality["tanggal_invalid"], quality["flag_bukan_biner"],
    ]):
        st.success("Pemeriksaan kualitas yang tersedia tidak menemukan masalah.")
    else:
        st.caption(
            "Perbedaan jumlah_booking dan status_terisi dilaporkan, bukan diperbaiki otomatis; "
            "keduanya dapat berbeda pada data operasional multi-lapangan."
        )


def render_dashboard(data: pd.DataFrame, quality: dict[str, int], source_name: str) -> None:
    """Render KPI dan visualisasi analisis pada halaman utama.

    Args:
        data: Dataset hasil normalisasi sebelum filter.
        quality: Ringkasan kualitas yang dihitung saat pemuatan.
        source_name: Nama file sumber data aktif.

    Returns:
        None. Fungsi menjalankan layout dan komponen interaktif Streamlit.
    """
    st.markdown(
        """
        <style>
            :root { --ink: #18332f; --green: #147d64; }
            .block-container { padding-top: 1.7rem; padding-bottom: 2rem; }
            h1, h2, h3 { color: var(--ink); }
            [data-testid="stMetric"] {
                background: linear-gradient(135deg, #f3f8f5, #fffdf6);
                border: 1px solid #dce8e1; border-radius: 8px; padding: 14px 16px;
            }
            [data-testid="stMetricValue"] { color: var(--green); }
            [data-testid="stSidebar"] { border-right: 1px solid #dce8e1; }
        </style>
        """,
        unsafe_allow_html=True,
    )
    st.title("Dasbor Booking Lasdo")
    st.caption(f"Analisis operasional per slot waktu | Sumber aktif: {source_name}")

    source_values = data["sumber_data"].str.lower().unique().tolist()
    if any("dummy" in value or "asumsi" in value or "simulasi" in value for value in source_values):
        st.warning(
            "Data aktif mengandung penanda simulasi/dummy. Unggah data primer UMKM sebelum "
            "memakai angka ini untuk keputusan operasional atau pricing."
        )
    else:
        st.success("Data aktif tidak terdeteksi sebagai simulasi berdasarkan kolom sumber_data.")

    filtered = filter_data(data)
    if filtered.empty:
        st.info("Tidak ada baris yang sesuai dengan filter saat ini.")
        return

    occupied_slots = int(filtered["status_terisi"].sum())
    occupancy = float(filtered["status_terisi"].mean() * 100)
    total_days = int(filtered["tanggal"].dt.date.nunique())
    booking_total = float(filtered["jumlah_booking"].sum())
    first_date = filtered["tanggal"].min().strftime("%d %b %Y")
    last_date = filtered["tanggal"].max().strftime("%d %b %Y")

    st.subheader("Ringkasan periode")
    st.caption(f"{first_date} sampai {last_date} | {total_days:,} hari terpilih")
    first_metrics = st.columns(2)
    first_metrics[0].metric("Okupansi slot", f"{occupancy:.1f}%")
    first_metrics[1].metric("Slot terisi", f"{occupied_slots:,}")
    second_metrics = st.columns(2)
    second_metrics[0].metric("Jumlah booking", f"{booking_total:,.0f}")
    second_metrics[1].metric("Tanggal dianalisis", f"{total_days:,}")

    st.subheader("Pola okupansi")
    hourly_column, day_column = st.columns([1.2, 1])
    with hourly_column:
        st.markdown("**Okupansi per slot jam**")
        st.altair_chart(make_hourly_chart(filtered), use_container_width=True)
    with day_column:
        st.markdown("**Perbandingan hari**")
        day_summary = (
            filtered.groupby("hari", as_index=False, observed=True)
            .agg(okupansi=("status_terisi", "mean"), jumlah_slot=("status_terisi", "size"))
        )
        day_summary["okupansi_pct"] = day_summary["okupansi"] * 100
        day_chart = (
            alt.Chart(day_summary)
            .mark_bar(cornerRadiusEnd=4, color="#147D64")
            .encode(
                x=alt.X("hari:N", title="Hari", sort=DAY_ORDER),
                y=alt.Y("okupansi_pct:Q", title="Okupansi (%)", scale=alt.Scale(domain=[0, 100])),
                tooltip=[
                    alt.Tooltip("hari:N", title="Hari"),
                    alt.Tooltip("okupansi_pct:Q", title="Okupansi", format=".1f"),
                    alt.Tooltip("jumlah_slot:Q", title="Jumlah slot"),
                ],
            )
            .properties(height=290)
        )
        st.altair_chart(day_chart, use_container_width=True)

    heatmap_column, category_column = st.columns([1.2, 1])
    with heatmap_column:
        st.markdown("**Peta okupansi hari dan jam**")
        st.altair_chart(make_day_hour_heatmap(filtered), use_container_width=True)
    with category_column:
        st.markdown("**Hari kerja, akhir pekan, dan libur**")
        category_summary = (
            filtered.groupby("kategori_hari", as_index=False)
            .agg(okupansi=("status_terisi", "mean"), jumlah_slot=("status_terisi", "size"))
        )
        category_summary["okupansi_pct"] = category_summary["okupansi"] * 100
        category_chart = (
            alt.Chart(category_summary)
            .mark_bar(cornerRadiusEnd=4)
            .encode(
                x=alt.X(
                    "kategori_hari:N", title="Kategori",
                    sort=["Hari kerja", "Akhir pekan", "Hari libur nasional"],
                ),
                y=alt.Y("okupansi_pct:Q", title="Okupansi (%)", scale=alt.Scale(domain=[0, 100])),
                color=alt.Color(
                    "kategori_hari:N", title="Kategori",
                    scale=alt.Scale(
                        domain=["Hari kerja", "Akhir pekan", "Hari libur nasional"],
                        range=["#147D64", "#f2c14e", "#d66b4d"],
                    ),
                ),
                tooltip=[
                    alt.Tooltip("kategori_hari:N", title="Kategori"),
                    alt.Tooltip("okupansi_pct:Q", title="Okupansi", format=".1f"),
                    alt.Tooltip("jumlah_slot:Q", title="Jumlah slot"),
                ],
            )
            .properties(height=250)
        )
        st.altair_chart(category_chart, use_container_width=True)

    st.subheader("Penggunaan dan tren")
    usage_column, trend_column = st.columns([1, 1.4])
    with usage_column:
        st.markdown("**Proporsi slot terisi berdasarkan penggunaan**")
        usage = (
            filtered.loc[filtered["status_terisi"].eq(1)]
            .groupby("jenis_penggunaan", as_index=False)
            .size()
            .rename(columns={"size": "jumlah_slot"})
        )
        if usage.empty:
            st.info("Belum ada slot terisi pada filter ini.")
        else:
            usage_chart = (
                alt.Chart(usage)
                .mark_arc(innerRadius=62, outerRadius=110)
                .encode(
                    theta=alt.Theta("jumlah_slot:Q"),
                    color=alt.Color("jenis_penggunaan:N", title="Penggunaan"),
                    tooltip=[
                        alt.Tooltip("jenis_penggunaan:N", title="Jenis penggunaan"),
                        alt.Tooltip("jumlah_slot:Q", title="Slot terisi"),
                    ],
                )
                .properties(height=270)
            )
            st.altair_chart(usage_chart, use_container_width=True)

    with trend_column:
        st.markdown("**Tren okupansi bulanan**")
        monthly = (
            filtered.groupby("bulan", as_index=False)
            .agg(okupansi=("status_terisi", "mean"), jumlah_slot=("status_terisi", "size"))
        )
        monthly["okupansi_pct"] = monthly["okupansi"] * 100
        monthly_chart = (
            alt.Chart(monthly)
            .mark_line(point=True, color="#d66b4d", strokeWidth=3)
            .encode(
                x=alt.X("bulan:T", title="Bulan", axis=alt.Axis(format="%b %Y")),
                y=alt.Y("okupansi_pct:Q", title="Okupansi (%)", scale=alt.Scale(domain=[0, 100])),
                tooltip=[
                    alt.Tooltip("bulan:T", title="Bulan", format="%B %Y"),
                    alt.Tooltip("okupansi_pct:Q", title="Okupansi", format=".1f"),
                    alt.Tooltip("jumlah_slot:Q", title="Jumlah slot"),
                ],
            )
            .properties(height=270)
            .interactive()
        )
        st.altair_chart(monthly_chart, use_container_width=True)

    season_summary = (
        filtered.groupby("musim", as_index=False)
        .agg(okupansi=("status_terisi", "mean"), jumlah_slot=("status_terisi", "size"))
    )
    season_summary["okupansi_pct"] = season_summary["okupansi"] * 100
    st.markdown("**Perbandingan okupansi berdasarkan musim**")
    st.dataframe(
        season_summary[["musim", "jumlah_slot", "okupansi_pct"]].rename(
            columns={
                "musim": "Musim", "jumlah_slot": "Jumlah slot", "okupansi_pct": "Okupansi (%)"
            }
        ).style.format({"Okupansi (%)": "{:.1f}%"}),
        hide_index=True,
        use_container_width=True,
    )

    st.subheader("Akhir pekan sekitar hari libur")
    holiday_dates = set(data.loc[data["is_libur_nasional"].eq(1), "tanggal"].dt.normalize())
    weekends = filtered.loc[filtered["is_weekend"].eq(1)].copy()
    weekends["kategori_weekend"] = weekends["tanggal"].dt.normalize().map(
        lambda day: "Long weekend"
        if any(abs((day - holiday).days) <= 2 for holiday in holiday_dates)
        else "Akhir pekan reguler"
    )
    long_weekend_summary = (
        weekends.groupby("kategori_weekend", as_index=False)
        .agg(okupansi=("status_terisi", "mean"), jumlah_slot=("status_terisi", "size"))
    )
    if long_weekend_summary.empty:
        st.info("Filter saat ini tidak mencakup tanggal akhir pekan.")
    else:
        long_weekend_summary["okupansi_pct"] = long_weekend_summary["okupansi"] * 100
        st.dataframe(
            long_weekend_summary[["kategori_weekend", "jumlah_slot", "okupansi_pct"]].rename(
                columns={
                    "kategori_weekend": "Kategori akhir pekan",
                    "jumlah_slot": "Jumlah slot",
                    "okupansi_pct": "Okupansi (%)",
                }
            ).style.format({"Okupansi (%)": "{:.1f}%"}),
            hide_index=True,
            use_container_width=True,
        )

    show_quality_panel(filtered, quality)
    with st.expander("Pratinjau data terfilter"):
        st.dataframe(filtered[REQUIRED_COLUMNS], hide_index=True, use_container_width=True)
        st.download_button(
            "Unduh data terfilter",
            data=filtered[REQUIRED_COLUMNS].to_csv(index=False).encode("utf-8"),
            file_name="booking_lasdo_terfilter.csv",
            mime="text/csv",
        )


def main() -> None:
    """Pilih sumber data, validasi CSV, lalu jalankan dashboard.

    File unggahan memiliki prioritas atas CSV lokal. Tanpa unggahan, aplikasi
    memuat dataset proyek dan menandainya secara eksplisit sebagai data dummy.
    """
    st.set_page_config(
        page_title="Dasbor Booking Lasdo",
        page_icon="📊",
        layout="wide",
        initial_sidebar_state="expanded",
    )
    st.sidebar.title("Lasdo Family Futsal")
    st.sidebar.caption("Dasbor pemantauan booking")
    uploaded_file = st.sidebar.file_uploader(
        "Unggah CSV data booking UMKM",
        type=["csv"],
        help="CSV harus memakai 12 kolom yang digunakan notebook analisis.",
    )

    try:
        if uploaded_file is not None:
            raw_data = load_csv(uploaded_file.getvalue())
            source_name = f"Unggahan: {uploaded_file.name}"
        elif DEFAULT_CSV.exists():
            raw_data = load_csv(DEFAULT_CSV)
            source_name = "Data proyek (CSV lokal)"
            st.sidebar.info("CSV lokal adalah data proyek; periksa penanda sumber sebelum digunakan.")
        else:
            st.error(f"CSV default tidak ditemukan: {DEFAULT_CSV}")
            st.stop()
    except ValueError as error:
        st.error(str(error))
        st.stop()

    prepared_data, quality = prepare_data(raw_data)
    if prepared_data.empty:
        st.error("Tidak ada baris dengan tanggal valid untuk ditampilkan.")
        st.stop()
    render_dashboard(prepared_data, quality, source_name)


if __name__ == "__main__":
    main()